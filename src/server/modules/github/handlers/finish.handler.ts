import { githubContract } from '../../../../shared/contracts/github.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { FinishService } from '../services/finish.service';

type Operation = typeof githubContract.finish;

/** `github:finish`: espera o login do GitHub terminar. */
export class FinishHandler implements Handler {
  readonly contract = githubContract.finish;

  constructor(private readonly service: FinishService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input.id);
  }
}
