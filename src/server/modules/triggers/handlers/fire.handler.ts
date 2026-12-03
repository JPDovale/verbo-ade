import { triggersContract } from '../../../../shared/contracts/triggers.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { FireService } from '../services/fire.service';

type Operation = typeof triggersContract.fire;

/** `triggers:fire`: dispara o gatilho agora, fora do horário. */
export class FireHandler implements Handler {
  readonly contract = triggersContract.fire;

  constructor(private readonly service: FireService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input.project, input.slug);
  }
}
