import { triggersContract } from '../../../../shared/contracts/triggers.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ForgetService } from '../services/forget.service';

type Operation = typeof triggersContract.forget;

/** `triggers:forget`: esquece o estado desta máquina dos gatilhos de uma pasta. */
export class ForgetHandler implements Handler {
  readonly contract = triggersContract.forget;

  constructor(private readonly service: ForgetService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const forgotten = this.service.execute(input.project);
    return Promise.resolve(
      forgotten.ok ? ok({ project: input.project, forgotten: forgotten.value }) : forgotten,
    );
  }
}
