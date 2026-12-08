import { projectsContract } from '../../../../shared/contracts/projects.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { FoldersService } from '../services/folders.service';

type Operation = typeof projectsContract.folders;

/** `projects:folders`: as outras pastas do contexto do projeto, com onde cada uma está aqui. */
export class FoldersHandler implements Handler {
  readonly contract = projectsContract.folders;

  constructor(private readonly service: FoldersService) {}

  async handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const folders = await this.service.execute(input.path);
    return folders.ok ? ok({ folders: folders.value }) : folders;
  }
}
