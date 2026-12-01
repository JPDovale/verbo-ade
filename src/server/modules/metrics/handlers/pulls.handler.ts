import { metricsContract } from '../../../../shared/contracts/metrics.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { PullsService } from '../services/pulls.service';

type Operation = typeof metricsContract.pulls;

export class PullsHandler implements Handler {
  readonly contract = metricsContract.pulls;

  constructor(private readonly service: PullsService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
