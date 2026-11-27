import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { settingsFileSchema, type SettingsFile } from '../../../../shared/schemas/settings.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

const SETTINGS = 'imago.yaml';

/** O que mora na raiz da pasta de configuração (inclusive o git, para versioná-la); o resto não pertence a ela. */
const KNOWN: Readonly<Record<string, 'file' | 'folder'>> = {
  [SETTINGS]: 'file',
  agents: 'folder',
  '.git': 'folder',
  '.gitignore': 'file',
};

/** A raiz da pasta de configuração (`~/.imago`): as preferências e o que não devia estar ali. */
export class LayoutRepository {
  constructor(private readonly documents: DocumentsProvider) {}

  /** `imago.yaml` validado (sem arquivo, as preferências padrão). */
  settings(): Result<SettingsFile, AppError> {
    const data = this.documents.readData(SETTINGS);
    if (!data.ok) return data.error.code === 'not-found' ? ok({ version: 1 }) : data;
    const file = settingsFileSchema.safeParse(data.value);
    if (!file.success)
      return fail({
        code: 'invalid-settings',
        message: `${SETTINGS}: ${describeIssues(file.error)}`,
      });
    return ok(file.data);
  }

  /** Grava `imago.yaml` inteiro. */
  save(settings: SettingsFile): Result<SettingsFile, AppError> {
    const written = this.documents.writeData(SETTINGS, settings);
    return written.ok ? ok(settings) : written;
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
