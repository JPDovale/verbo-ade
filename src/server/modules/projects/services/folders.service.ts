import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ContextFolder } from '../../../../shared/schemas/project.schema';
import type { ManifestsRepository } from '../repositories/manifests.repository';
import type { LocateService } from './locate.service';

/**
 * As outras pastas do contexto de um projeto: as do `verbo.yaml` dele, cada uma com onde está nesta
 * máquina. Um clone ainda não indicado é procurado ao lado do projeto (a pasta com o nome do
 * repositório, se o `origin` dela é o mesmo) e, achado, fica anotado; um clone anotado que sumiu
 * (ou trocou de `origin`) volta a não ter lugar.
 */
export class FoldersService {
  constructor(
    private readonly manifests: ManifestsRepository,
    private readonly locate: LocateService,
  ) {}

  async execute(project: string): Promise<Result<ContextFolder[], AppError>> {
    const manifest = this.manifests.read(project);
    if (!manifest.ok) return manifest;
    const folders: ContextFolder[] = [];
    for (const folder of manifest.value?.folders ?? []) {
      const path = await this.locate.execute(project, folder.remote);
      if (!path.ok) return path;
      folders.push({ ...folder, path: path.value });
    }
    return ok(folders);
  }
}
