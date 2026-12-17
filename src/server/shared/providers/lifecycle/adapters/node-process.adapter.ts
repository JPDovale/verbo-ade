import { readFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { dirname, join } from 'node:path';
import { appImageArgs } from '../../../../../shared/kernel/appimage';
import type { AppError } from '../../../../../shared/kernel/error';
import { buildPrint } from '../../../../../shared/kernel/fingerprint';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { Command } from '../../../../../shared/schemas/host.schema';
import { LifecycleProvider, type Identity } from '../lifecycle.provider';

/** O código de saída que pede ao serviço do sistema para subir o servidor de novo. */
const RESTART_CODE = 75;
/** O tempo para a resposta do `host:restart` sair antes de o processo acabar. */
const RESTART_DELAY_MS = 300;

/**
 * O que marca a impressão do código de um servidor sem interface. Ele sai do mesmo `server.js` do
 * app, mas não é o mesmo servidor (não tem a transcrição): com outra impressão, um app instalado na
 * mesma máquina vê um build que não é o dele e troca o serviço pelo seu, em vez de adotar este.
 */
const HEADLESS_MARK = '-headless';

/** De onde baixar as versões, no `package.json` do pacote sem interface; `null` quando ele não diz. */
function releasesOf(manifest: unknown): string | null {
  if (typeof manifest !== 'object' || manifest === null || !('releases' in manifest)) return null;
  return typeof manifest.releases === 'string' && manifest.releases !== ''
    ? manifest.releases
    : null;
}

/** Onde e como o servidor está rodando (a montagem tira isso do processo e do ambiente). */
export interface Runtime {
  /** O executável: o Node, ou o binário do Electron em modo Node. */
  readonly execPath: string;
  /** O script do servidor (`out/main/server.js`). */
  readonly script: string;
  /** O `package.json` do app, de onde sai a versão. */
  readonly packageFile: string;
  /** Rodando no binário do Electron (`ELECTRON_RUN_AS_NODE`). */
  readonly electron: boolean;
  /** O AppImage de onde o app roda: o serviço o chama, e não o script, que muda a cada montagem. */
  readonly appImage: string | undefined;
  /**
   * Rodando sem interface (`VERBO_HEADLESS`): o serviço do sistema o sobe de novo do mesmo jeito, e
   * a impressão do código dele não é a do servidor do app.
   */
  readonly headless?: boolean;
  /**
   * A pasta `current` do pacote sem interface instalado (`VERBO_SERVER_HOME`), quando ele roda de
   * lá: o serviço do sistema o sobe por ela, e não pela pasta da versão, para uma versão nova entrar
   * só trocando o `current`.
   */
  readonly home?: string | undefined;
  /** O ambiente que o serviço do sistema precisa repassar (a pasta privada, por exemplo). */
  readonly env: Readonly<Record<string, string>>;
}

/** O processo do Node: `process`, `os.hostname` e o `package.json` do app. */
export class NodeProcessAdapter extends LifecycleProvider {
  constructor(
    private readonly runtime: Runtime,
    private readonly exit: (code: number) => void = (code) => process.exit(code),
  ) {
    super();
  }

  /** A identidade de quando o processo subiu: o código no disco pode mudar (uma atualização). */
  private known: Identity | undefined;

  override identity(): Result<Identity, AppError> {
    if (this.known) return ok(this.known);
    try {
      const manifest: unknown = JSON.parse(readFileSync(this.runtime.packageFile, 'utf8'));
      const version =
        typeof manifest === 'object' && manifest !== null && 'version' in manifest
          ? String(manifest.version)
          : '0.0.0';
      const print = buildPrint(version, readFileSync(this.runtime.script, 'utf8'));
      const build = this.runtime.headless ? `${print}${HEADLESS_MARK}` : print;
      const home = this.home();
      this.known = {
        version,
        build,
        hostname: hostname(),
        releases: releasesOf(manifest),
        root: home === undefined ? null : dirname(home),
      };
      return ok(this.known);
    } catch (error) {
      return fail({ code: 'identity-failed', message: String(error) });
    }
  }

  override command(): Result<Command, AppError> {
    const electron = this.runtime.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {};
    const headless = this.runtime.headless ? { VERBO_HEADLESS: '1' } : {};
    const env = { ...this.runtime.env, ...electron, ...headless };
    if (this.runtime.appImage)
      return ok({ exec: this.runtime.appImage, args: appImageArgs('serve'), env });
    const home = this.home();
    if (home !== undefined)
      return ok({
        exec: join(home, 'bin', 'node'),
        args: [join(home, 'out', 'main', 'server.js'), 'serve'],
        env: { ...env, VERBO_SERVER_HOME: home },
      });
    return ok({ exec: this.runtime.execPath, args: [this.runtime.script, 'serve'], env });
  }

  /** A pasta `current` do pacote sem interface, só no servidor sem interface que roda dela. */
  private home(): string | undefined {
    return this.runtime.headless ? this.runtime.home : undefined;
  }

  override restart(): Result<boolean, AppError> {
    setTimeout(() => this.exit(RESTART_CODE), RESTART_DELAY_MS);
    return ok(true);
  }
}
