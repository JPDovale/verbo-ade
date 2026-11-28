import { testsContract } from '../../../../shared/contracts/tests.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { CancelService } from '../services/cancel.service';

type Operation = typeof testsContract.cancel;

/** `tests:cancel`: cancela uma execução de testes. */
export class CancelHandler implements Handler {
  readonly contract = testsContract.cancel;

  constructor(private readonly service: CancelService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input.id);
  }
}
