import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { type Appearance, appearanceFileStored } from '../../../../shared/schemas/settings.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** As preferências moram em `config/`, um arquivo por área; a aparência é a primeira. */
const APPEARANCE = 'config/appearance.yaml';

/** O que mora na raiz da pasta de configuração (inclusive o git, para versioná-la); o resto não pertence a ela. */
const KNOWN: Readonly<Record<string, 'file' | 'folder'>> = {
  config: 'folder',
  agents: 'folder',
  rooms: 'folder',
  chats: 'folder',
  /** A dos pacotes de ícones, de quando os agentes eram mascotes: não é mais lida, mas não sobra. */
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

  /** As entradas da raiz que não são nenhuma das conhecidas (ou são do tipo errado). */
  strays(): Result<readonly string[], AppError> {
    const entries = this.documents.list('.');
    if (!entries.ok) return entries;
    return ok(
      entries.value.filter((entry) => KNOWN[entry.name] !== entry.kind).map((entry) => entry.name),
    );
  }
}
