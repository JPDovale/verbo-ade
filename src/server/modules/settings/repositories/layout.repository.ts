import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import {
  type Appearance,
  appearanceFileStored,
  type IconPackFile,
  iconPackSchema,
} from '../../../../shared/schemas/settings.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** As preferências moram em `config/`, um arquivo por área; a aparência é a primeira. */
const APPEARANCE = 'config/appearance.yaml';

/** Os pacotes de ícones que o usuário acrescenta, um SVG cada. */
const ICONS = 'icons';

/** O maior pacote lido (um SVG de desenho passa longe disso). */
const LARGEST_PACK = 512 * 1024;

/** O que mora na raiz da pasta de configuração (inclusive o git, para versioná-la); o resto não pertence a ela. */
const KNOWN: Readonly<Record<string, 'file' | 'folder'>> = {
  config: 'folder',
  agents: 'folder',
  rooms: 'folder',
  chats: 'folder',
  icons: 'folder',
  '.git': 'folder',
  '.gitignore': 'file',
};

/** A pasta de configuração (`~/.verbo-ade`): os arquivos de preferências e o que não devia estar ali. */
export class LayoutRepository {
  constructor(private readonly documents: DocumentsProvider) {}

  /** `config/appearance.yaml` validado (sem arquivo, a aparência padrão). */
  appearance(): Result<Appearance, AppError> {
    const data = this.documents.readData(APPEARANCE);
    if (!data.ok) return data.error.code === 'not-found' ? ok({}) : data;
    const file = appearanceFileStored.safeParse(data.value);
    if (!file.success)
      return fail({
        code: 'invalid-settings',
        message: `${APPEARANCE}: ${describeIssues(file.error)}`,
      });
    const { version: _version, ...appearance } = file.data;
    return ok(appearance);
  }

  /** Grava `config/appearance.yaml` inteiro (criando `config/`, se faltar). */
  saveAppearance(appearance: Appearance): Result<Appearance, AppError> {
    const written = this.documents.writeData(APPEARANCE, { version: 1, ...appearance });
    return written.ok ? ok(appearance) : written;
  }

  /**
   * Os pacotes de ícones de `icons/`: os `<id>.svg` com id em kebab-case e tamanho razoável, em ordem
   * de nome (o resto é ignorado).
   */
  packs(): Result<readonly IconPackFile[], AppError> {
    const entries = this.documents.list(ICONS);
    if (!entries.ok) return entries;
    const files = entries.value
      .filter((entry) => entry.kind === 'file' && entry.name.endsWith('.svg'))
      .map((entry) => entry.name)
      .toSorted();
    const packs: IconPackFile[] = [];
    for (const name of files) {
      const source = this.documents.readText(`${ICONS}/${name}`);
      if (!source.ok) return source;
      const pack = iconPackSchema.safeParse({ id: name.slice(0, -4), source: source.value });
      if (pack.success && pack.data.source.length <= LARGEST_PACK) packs.push(pack.data);
    }
    return ok(packs);
  }

  /** As entradas da raiz que não são nenhuma das conhecidas (ou são do tipo errado). */
  strays(): Result<readonly string[], AppError> {
    const entries = this.documents.list('.');
    if (!entries.ok) return entries;
    return ok(
      entries.value.filter((entry) => KNOWN[entry.name] !== entry.kind).map((entry) => entry.name),
    );
  }
}
