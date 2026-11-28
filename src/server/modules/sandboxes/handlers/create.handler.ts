import { sandboxesContract } from '../../../../shared/contracts/sandboxes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { CreateService } from '../services/create.service';

type Operation = typeof sandboxesContract.create;

/** `sandboxes:create`: sobe a aplicação na pasta dada, no sandbox dela (sem cópia nem branch). */
export class CreateHandler implements Handler {
  readonly contract = sandboxesContract.create;

  constructor(private readonly service: CreateService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input.folder);
  }
}
