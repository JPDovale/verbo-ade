import { projectsContract } from '../../../../shared/contracts/projects.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { AttachService } from '../services/attach.service';

type Operation = typeof projectsContract.attach;

/** `projects:attach`: junta ao contexto do projeto o repositório da pasta (ou diz onde ele está aqui). */
export class AttachHandler implements Handler {
  readonly contract = projectsContract.attach;

  constructor(private readonly service: AttachService) {}

  async handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const folders = await this.service.execute(input.path, input.folder);
    return folders.ok ? ok({ folders: folders.value }) : folders;
  }
}
