import { codeHostContract } from '../../../../shared/contracts/code-host.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { CancelService } from '../services/cancel.service';

type Operation = typeof codeHostContract.cancel;

/** `code-host:cancel`: desiste do login da hospedagem. */
export class CancelHandler implements Handler {
  readonly contract = codeHostContract.cancel;

  constructor(private readonly service: CancelService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.id));
  }
}
