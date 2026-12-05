import { codeHostContract } from '../../../../shared/contracts/code-host.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { RemoveService } from '../services/remove.service';

type Operation = typeof codeHostContract.remove;

/** `code-host:remove`: tira uma conta da hospedagem desta máquina. */
export class RemoveHandler implements Handler {
  readonly contract = codeHostContract.remove;

  constructor(private readonly service: RemoveService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.id));
  }
}
