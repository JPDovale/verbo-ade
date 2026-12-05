import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Project } from '../../../../shared/schemas/project.schema';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { ManifestsRepository } from '../repositories/manifests.repository';
import type { OpenedRepository } from '../repositories/opened.repository';
import type { DescribeService } from './describe.service';

/**
 * Abre um projeto nesta máquina: a raiz do repositório git que contém a pasta. Sem `.verbo`, ela
 * nasce com o `verbo.yaml` (o nome é o da pasta); com uma, ela é lida como está.
 */
export class AddService {
  constructor(
    private readonly git: GitProvider,
    private readonly manifests: ManifestsRepository,
    private readonly opened: OpenedRepository,
    private readonly describe: DescribeService,
  ) {}

  async execute(folder: string): Promise<Result<Project, AppError>> {
    const root = await this.git.root(folder);
    if (!root.ok) return root;
    const manifest = this.manifests.read(root.value);
    if (!manifest.ok) return manifest;
    const project = await this.describe.execute(root.value);
    if (!project.ok) return project;
    if (manifest.value === null) {
      const created = this.manifests.write(root.value, { version: 1, name: project.value.name });
      if (!created.ok) return created;
    }
    const added = this.opened.add(root.value);
    return added.ok ? project : added;
  }
}
