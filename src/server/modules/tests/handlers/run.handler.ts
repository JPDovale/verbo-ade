import { testsContract } from '../../../../shared/contracts/tests.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { RequestService } from '../services/request.service';

type Operation = typeof testsContract.run;

/** `tests:run`: pede testes do código da pasta como está agora. */
export class RunHandler implements Handler {
  readonly contract = testsContract.run;

  constructor(private readonly service: RequestService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(
      this.service.execute({ source: input.source, suites: input.suites, requester: null }),
    );
  }
}
