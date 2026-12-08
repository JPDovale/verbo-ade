import type { AppError } from '../../../../shared/kernel/error';
import { remoteKey } from '../../../../shared/kernel/remote';
import type { Result } from '../../../../shared/kernel/result';
import type { ContextFolder } from '../../../../shared/schemas/project.schema';
import type { ManifestsRepository } from '../repositories/manifests.repository';
import type { FoldersService } from './folders.service';

/**
 * Tira do contexto de um projeto o repositório desse `origin`: ele sai do `verbo.yaml` do projeto (os
 * arquivos dele ficam onde estão, e o clone continua anotado nesta máquina, se ele voltar).
 */
export class DetachService {
  constructor(
    private readonly manifests: ManifestsRepository,
    private readonly folders: FoldersService,
  ) {}

  execute(project: string, remote: string): Promise<Result<ContextFolder[], AppError>> {
    const manifest = this.manifests.read(project);
    if (!manifest.ok) return Promise.resolve(manifest);
    if (manifest.value !== null) {
      const { folders = [], ...rest } = manifest.value;
      const kept = folders.filter((folder) => remoteKey(folder.remote) !== remoteKey(remote));
      const written = this.manifests.write(
        project,
        kept.length === 0 ? rest : { ...rest, folders: kept },
      );
      if (!written.ok) return Promise.resolve(written);
    }
    return this.folders.execute(project);
  }
}
