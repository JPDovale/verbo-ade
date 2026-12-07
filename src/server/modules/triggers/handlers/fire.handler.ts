import { triggersContract } from '../../../../shared/contracts/triggers.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { ManualService } from '../services/manual.service';

type Operation = typeof triggersContract.fire;

/** `triggers:fire`: dispara o gatilho agora, fora do horário (um dos pull requests revisa o da vez). */
export class FireHandler implements Handler {
  readonly contract = triggersContract.fire;

  constructor(private readonly service: ManualService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input.project, input.slug);
  }
}
