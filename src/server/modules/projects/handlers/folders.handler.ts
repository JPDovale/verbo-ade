import { projectsContract } from '../../../../shared/contracts/projects.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { FoldersService } from '../services/folders.service';
import type { PrimaryService } from '../services/primary.service';

type Operation = typeof projectsContract.folders;

/**
 * `projects:folders`: as outras pastas do contexto do projeto, com onde cada uma está aqui, e o
 * principal do contexto de que ele é pasta (quando é).
 */
export class FoldersHandler implements Handler {
  readonly contract = projectsContract.folders;

  constructor(
    private readonly service: FoldersService,
    private readonly primary: PrimaryService,
  ) {}

  async handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const folders = await this.service.execute(input.path);
    if (!folders.ok) return folders;
    const primary = await this.primary.execute(input.path);
    return primary.ok ? ok({ folders: folders.value, primary: primary.value }) : primary;
  }
}
