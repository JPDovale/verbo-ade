import { tokensContract } from '../../../../shared/contracts/tokens.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { SummaryService } from '../services/summary.service';

type Operation = typeof tokensContract.summary;

/** `tokens:summary`: o uso de tokens desta máquina nos últimos dias. */
export class SummaryHandler implements Handler {
  readonly contract = tokensContract.summary;

  constructor(private readonly service: SummaryService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.days, input.timeZone));
  }
}
