import { triggersContract } from '../../../../shared/contracts/triggers.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { RemoveService } from '../services/remove.service';

type Operation = typeof triggersContract.remove;

/** `triggers:remove`: apaga um gatilho do projeto. */
export class RemoveHandler implements Handler {
  readonly contract = triggersContract.remove;

  constructor(private readonly service: RemoveService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const removed = this.service.execute(input.project, input.slug);
    return Promise.resolve(removed.ok ? ok({ project: input.project, slug: input.slug }) : removed);
  }
}
