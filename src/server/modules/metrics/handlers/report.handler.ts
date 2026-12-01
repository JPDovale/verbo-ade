import { metricsContract } from '../../../../shared/contracts/metrics.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { ReportService } from '../services/report.service';

type Operation = typeof metricsContract.report;

export class ReportHandler implements Handler {
  readonly contract = metricsContract.report;

  constructor(private readonly service: ReportService) {}

  handle({ project }: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(project));
  }
}
