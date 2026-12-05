import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { ManifestsRepository } from '../repositories/manifests.repository';

/** As branches de um projeto: todas, a em que ele está e a base escolhida (`null` sem uma). */
export interface Branches {
  readonly branches: readonly string[];
  readonly current: string | null;
  readonly base: string | null;
}

/** As branches do repositório de um projeto, com a base que o `verbo.yaml` guarda. */
export class BranchesService {
  constructor(
    private readonly git: GitProvider,
    private readonly manifests: ManifestsRepository,
  ) {}

  async execute(project: string): Promise<Result<Branches, AppError>> {
    const branches = await this.git.branches(project);
    if (!branches.ok) return branches;
    const current = await this.git.current(project);
    if (!current.ok) return current;
    const manifest = this.manifests.read(project);
    if (!manifest.ok) return manifest;
    return ok({
      branches: branches.value,
      current: current.value,
      base: manifest.value?.base ?? null,
    });
  }
}
