import { triggersContract } from '../../../../shared/contracts/triggers.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { ArmService } from '../services/arm.service';

type Operation = typeof triggersContract.arm;

/** `triggers:arm`: liga ou desliga um gatilho para a pessoa, nesta máquina. */
export class ArmHandler implements Handler {
  readonly contract = triggersContract.arm;

  constructor(private readonly service: ArmService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.project, input.slug, input.on));
  }
}
