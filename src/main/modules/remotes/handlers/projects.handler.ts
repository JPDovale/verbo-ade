import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { ProjectsService } from '../services/projects.service';

type Operation = typeof remotesContract.projects;

/** `remotes:projects`: os projetos abertos numa máquina, sem trocar a máquina em foco. */
export class ProjectsHandler implements Handler {
  readonly contract = remotesContract.projects;

  constructor(private readonly service: ProjectsService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input.machine);
  }
}
