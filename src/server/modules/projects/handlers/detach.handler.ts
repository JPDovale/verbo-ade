import { projectsContract } from '../../../../shared/contracts/projects.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { DetachService } from '../services/detach.service';

type Operation = typeof projectsContract.detach;

/** `projects:detach`: tira do contexto do projeto o repositório desse `origin`. */
export class DetachHandler implements Handler {
  readonly contract = projectsContract.detach;

  constructor(private readonly service: DetachService) {}

  async handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const folders = await this.service.execute(input.path, input.remote);
    return folders.ok ? ok({ folders: folders.value }) : folders;
  }
}
