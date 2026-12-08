import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { verboFolderOf } from '../../../../shared/kernel/place';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { type Manifest, manifestStored } from '../../../../shared/schemas/project.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** Na `.verbo` de um projeto: o que marca a pasta como um projeto do Verbo ADE. */
const FILE = 'verbo.yaml';

/** O `.verbo/verbo.yaml` de um projeto, pelo provider com raiz no disco. */
export class ManifestsRepository {
  constructor(private readonly disk: DocumentsProvider) {}

  /** O manifesto do projeto; `null` quando a `.verbo` ainda não tem um. */
  read(project: string): Result<Manifest | null, AppError> {
    const data = this.disk.readData(`${verboFolderOf(project)}/${FILE}`);
    if (!data.ok) return data.error.code === 'not-found' ? ok(null) : data;
    const manifest = manifestStored.safeParse(data.value);
    if (!manifest.success)
      return fail({
        code: 'invalid-manifest',
        message: `.verbo/${FILE}: ${describeIssues(manifest.error)}`,
      });
    return ok(manifest.data);
  }

  /** Grava o manifesto, sempre na mesma ordem dos campos (quem lê o diff no git agradece). */
  write(project: string, manifest: Manifest): Result<Manifest, AppError> {
    const { version, name, base, folders, context } = manifest;
    const ordered = {
      version,
      name,
      ...(base === undefined ? {} : { base }),
      ...(folders === undefined ? {} : { folders }),
      ...(context === undefined ? {} : { context }),
    };
    const written = this.disk.writeData(`${verboFolderOf(project)}/${FILE}`, ordered);
    return written.ok ? ok(manifest) : written;
  }

  /** Tira o manifesto da `.verbo` (para desfazer uma gravação quando antes não havia nenhum). */
  remove(project: string): Result<string, AppError> {
    return this.disk.remove(`${verboFolderOf(project)}/${FILE}`);
  }
}
