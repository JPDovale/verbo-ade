import { metricsContract } from '../../../../shared/contracts/metrics.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { DetailsService } from '../services/details.service';

type Operation = typeof metricsContract.pull;

/** `metrics:pull`: o PR como o GitHub o vê agora. */
export class PullHandler implements Handler {
  readonly contract = metricsContract.pull;

  constructor(private readonly service: DetailsService) {}

  handle({ url }: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(url);
  }
}
