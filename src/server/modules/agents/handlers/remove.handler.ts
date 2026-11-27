import { agentsContract } from '../../../../shared/contracts/agents.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { RemoveService } from '../services/remove.service';

type Operation = typeof agentsContract.remove;

/** `agents:remove`: apaga um agente (e a ligação dele com uma conta). */
export class RemoveHandler implements Handler {
  readonly contract = agentsContract.remove;

  constructor(private readonly service: RemoveService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const removed = this.service.execute(input.slug, input.project);
    return Promise.resolve(removed.ok ? ok({ slug: removed.value }) : removed);
  }
}
