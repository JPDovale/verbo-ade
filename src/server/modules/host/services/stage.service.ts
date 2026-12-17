import type { AppError } from '../../../../shared/kernel/error';
import { diskPathIn } from '../../../../shared/kernel/place';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Upgrade, UpgradeError } from '../../../../shared/schemas/host.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { DownloadProvider } from '../../../shared/providers/download/download.provider';
import type { UpgradeRepository } from '../repositories/upgrade.repository';
import type { RunService } from './run.service';

/** O nome da pasta de dentro do pacote. */
const PACKAGE = 'verbo-ade-server';
/** O maior `.sha256` aceito (uma linha só). */
const SUMS_MAX_BYTES = 1_024;

/**
 * O que preparar: a versão, a pasta das versões instaladas (`~/.local/share/verbo-ade-server`), de
 * onde baixar (a URL base das releases, do pacote que roda) e a pasta dos downloads (na privada, que
 * some no fim), as duas pastas com o caminho absoluto.
 */
export interface Stage {
  readonly version: string;
  readonly root: string;
  readonly releases: string | null;
  readonly downloads: string;
}

function failed(code: UpgradeError['code'], message: string): Result<never, UpgradeError> {
  return fail({ code, message });
}

/** A versão de um `package.json`, ou `null` quando ele não tem. */
function versionOf(manifest: Result<unknown, AppError>): string | null {
  if (!manifest.ok) return null;
  const data = manifest.value;
  if (typeof data !== 'object' || data === null || !('version' in data)) return null;
  return typeof data.version === 'string' ? data.version : null;
}

/** O SHA-256 da linha do `sha256sum` do pacote (`<64 hex>  <nome>`); `null` em outro formato. */
function digestOf(text: string, name: string): string | null {
  const [digest, file, ...rest] = text.replace(/\n$/, '').split('  ');
  const valid = rest.length === 0 && file === name && /^[0-9a-f]{64}$/.test(digest ?? '');
  return valid && digest !== undefined ? digest : null;
}

/**
 * Prepara, ao lado da versão que roda, a versão pedida pela interface, sem reiniciar:
 *
 * 1. Com a versão já instalada (inteira) na pasta das versões, nada é baixado: roda o `install.sh
 *    --stage` dela.
 * 2. Senão, lê o `.sha256` da release e baixa o pacote para a pasta dos downloads, conferido por ele
 *    (um que não bate é jogado fora).
 * 3. Extrai o pacote numa pasta nova e vazia (sem os donos do arquivo) e confere que ele é da versão
 *    pedida.
 * 4. Roda o `install.sh --stage` do pacote: ele põe a versão na pasta das versões, aponta o
 *    `current` para ela e apaga as antigas (fica esta e a de antes).
 *
 * Termina pronta (o `current` já é a versão nova; falta o reinício) ou falhou, com o motivo; a pasta
 * dos downloads some nos dois casos. O `current` só muda se o `install.sh` terminar bem.
 */
export class StageService {
  constructor(
    private readonly upgrades: UpgradeRepository,
    private readonly download: DownloadProvider,
    private readonly run: RunService,
    private readonly disk: DocumentsProvider,
  ) {}

  async execute(stage: Stage): Promise<Result<Upgrade | null, AppError>> {
    const prepared = await this.prepare(stage);
    this.disk.remove(diskPathIn(stage.downloads, '.'));
    return ok(prepared.ok ? this.upgrades.enter('ready') : this.upgrades.fail(prepared.error));
  }

  private async prepare(stage: Stage): Promise<Result<string, UpgradeError>> {
    const folder = this.installed(stage)
      ? ok(`${stage.root}/${stage.version}`)
      : await this.fetch(stage);
    if (!folder.ok) return folder;
    this.upgrades.enter('installing');
    return this.run.execute({
      command: `${folder.value}/install.sh`,
      args: ['--stage'],
      env: { VERBO_SERVER_HOME: `${stage.root}/current` },
    });
  }

  /** A versão já está inteira na pasta das versões: o Node, o servidor, o instalador e a versão certa. */
  private installed({ root, version }: Stage): boolean {
    const at = (inside: string): string => diskPathIn(root, `${version}/${inside}`);
    const has = (folder: string, name: string): boolean => {
      const listed = this.disk.list(at(folder));
      return listed.ok && listed.value.some((entry) => entry.name === name);
    };
    return (
      has('bin', 'node') &&
      has('out/main', 'server.js') &&
      has('.', 'install.sh') &&
      versionOf(this.disk.readData(at('package.json'))) === version
    );
  }

  /** Baixa, confere e extrai o pacote da versão; devolve a pasta dele, já extraída. */
  private async fetch({
    version,
    releases,
    downloads,
  }: Stage): Promise<Result<string, UpgradeError>> {
    if (releases === null)
      return failed(
        'download-failed',
        'O pacote deste servidor não diz de onde baixar as versões.',
      );
    const name = `${PACKAGE}-${version}-linux-x64.tar.gz`;
    const url = `${releases}/v${version}/${name}`;
    const sums = await this.download.read(`${url}.sha256`, SUMS_MAX_BYTES);
    if (!sums.ok)
      return failed(
        sums.error.code === 'not-found' ? 'not-found' : 'download-failed',
        sums.error.message,
      );
    const sha256 = digestOf(sums.value, name);
    if (sha256 === null)
      return failed('download-failed', `${url}.sha256 não é a linha do sha256sum do pacote.`);
    const folder = this.disk.prepare(diskPathIn(downloads, version));
    if (!folder.ok) return failed('download-failed', folder.error.message);
    const archive = `${folder.value}/${name}`;
    const fetched = await this.download.fetch({ url, target: archive, sha256 }, (received, total) =>
      this.upgrades.advance(received, total),
    );
    if (!fetched.ok)
      return failed(
        fetched.error.code === 'download-corrupt' ? 'checksum-mismatch' : 'download-failed',
        fetched.error.message,
      );
    this.upgrades.enter('verifying');
    return this.unpack(archive, `${downloads}/${version}/package`, version);
  }

  /** Extrai o pacote numa pasta nova e vazia e confere que ele é o da versão pedida. */
  private async unpack(
    archive: string,
    into: string,
    version: string,
  ): Promise<Result<string, UpgradeError>> {
    const cleared = this.disk.remove(diskPathIn(into, '.'));
    const folder = cleared.ok ? this.disk.prepare(diskPathIn(into, '.')) : cleared;
    if (!folder.ok) return failed('install-failed', folder.error.message);
    const extracted = await this.run.execute({
      command: 'tar',
      args: ['-xzf', archive, '-C', folder.value, '--no-same-owner'],
      env: {},
    });
    if (!extracted.ok) return extracted;
    const found = versionOf(this.disk.readData(diskPathIn(into, `${PACKAGE}/package.json`)));
    if (found !== version)
      return failed(
        'install-failed',
        `O pacote baixado é da versão ${found ?? '(nenhuma)'}, e não da ${version}.`,
      );
    return ok(`${folder.value}/${PACKAGE}`);
  }
}
