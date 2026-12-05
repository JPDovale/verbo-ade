import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { ManifestsRepository } from '../repositories/manifests.repository';
import type { DescribeService } from './describe.service';

/**
 * Escolhe a branch base de um projeto: a de onde os sandboxes saem quando não se diz outra. Fica no
 * `.verbo/verbo.yaml` (versionado: é a base do time), e só uma branch que existe no repositório é
 * aceita. `null` tira a escolha.
 */
export class BaseService {
  constructor(
    private readonly git: GitProvider,
    private readonly manifests: ManifestsRepository,
    private readonly describe: DescribeService,
  ) {}

  async execute(project: string, branch: string | null): Promise<Result<string | null, AppError>> {
    if (branch !== null) {
      const branches = await this.git.branches(project);
      if (!branches.ok) return branches;
      if (!branches.value.includes(branch))
        return fail({
          code: 'unknown-branch',
          message: `A branch ${branch} não existe no repositório.`,
        });
    }
    const manifest = this.manifests.read(project);
    if (!manifest.ok) return manifest;
    const described = await this.describe.execute(project);
    if (!described.ok) return described;
    const kept = { version: 1, name: manifest.value?.name ?? described.value.name } as const;
    const written = this.manifests.write(
      project,
      branch === null ? kept : { ...kept, base: branch },
    );
    return written.ok ? ok(branch) : written;
  }
}
