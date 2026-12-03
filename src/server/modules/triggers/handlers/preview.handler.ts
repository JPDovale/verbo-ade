import { triggersContract } from '../../../../shared/contracts/triggers.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { PreviewService } from '../services/preview.service';

type Operation = typeof triggersContract.preview;

/** `triggers:preview`: os próximos horários de uma expressão cron no fuso. */
export class PreviewHandler implements Handler {
  readonly contract = triggersContract.preview;

  constructor(private readonly service: PreviewService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const next = this.service.execute(input.cron, input.timezone);
    return Promise.resolve(next.ok ? ok({ next: [...next.value] }) : next);
  }
}
