import { codeHostContract } from '../../../../shared/contracts/code-host.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { FinishService } from '../services/finish.service';

type Operation = typeof codeHostContract.finish;

/** `code-host:finish`: espera o login da hospedagem terminar. */
export class FinishHandler implements Handler {
  readonly contract = codeHostContract.finish;

  constructor(private readonly service: FinishService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input.id);
  }
}
