import type { AppError } from '../../../../shared/kernel/error';
import { remoteName } from '../../../../shared/kernel/remote';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ContextFolder } from '../../../../shared/schemas/project.schema';
import type { ManifestsRepository } from '../repositories/manifests.repository';
import type { LocateService } from './locate.service';

/**
 * O repositório principal do contexto de que o projeto faz parte (o `context` do `verbo.yaml`
 * dele), com onde ele está nesta máquina; `null` quando o projeto não é pasta de outro contexto.
 */
export class PrimaryService {
  constructor(
    private readonly manifests: ManifestsRepository,
    private readonly locate: LocateService,
  ) {}

  async execute(project: string): Promise<Result<ContextFolder | null, AppError>> {
    const manifest = this.manifests.read(project);
    if (!manifest.ok) return manifest;
    const remote = manifest.value?.context;
    if (remote === undefined) return ok(null);
    const path = await this.locate.execute(project, remote);
    return path.ok ? ok({ remote, name: remoteName(remote), path: path.value }) : path;
  }
}
