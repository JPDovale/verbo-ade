import { githubContract } from '../../../../shared/contracts/github.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { CancelService } from '../services/cancel.service';

type Operation = typeof githubContract.cancel;

/** `github:cancel`: desiste do login do GitHub. */
export class CancelHandler implements Handler {
  readonly contract = githubContract.cancel;

  constructor(private readonly service: CancelService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.id));
  }
}
