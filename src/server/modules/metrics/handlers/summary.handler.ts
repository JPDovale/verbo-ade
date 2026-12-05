import { metricsContract } from '../../../../shared/contracts/metrics.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { SummaryService } from '../services/summary.service';

type Operation = typeof metricsContract.summary;

export class SummaryHandler implements Handler {
  readonly contract = metricsContract.summary;

  constructor(private readonly service: SummaryService) {}

  handle({
    project,
    timeZone,
    limit,
  }: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(project, timeZone, limit));
  }
}
