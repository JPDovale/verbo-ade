import { codeHostContract } from '../../../../shared/contracts/code-host.contract';
import type { OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { DescribeService } from '../services/describe.service';

type Operation = typeof codeHostContract.describe;

/** `code-host:describe`: a hospedagem do código desta máquina, como o adapter dela a declara. */
export class DescribeHandler implements Handler {
  readonly contract = codeHostContract.describe;

  constructor(private readonly service: DescribeService) {}

  handle(): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
