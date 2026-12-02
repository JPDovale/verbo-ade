import { sandboxesContract } from '../../../../shared/contracts/sandboxes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SelectService } from '../services/select.service';

type Operation = typeof sandboxesContract.select;

/** `sandboxes:select`: os serviços dos composes que sobem na próxima subida do sandbox. */
export class SelectHandler implements Handler {
  readonly contract = sandboxesContract.select;

  constructor(private readonly service: SelectService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const chosen = this.service.execute(input.id, input.services);
    return Promise.resolve(
      chosen.ok ? ok({ id: input.id, services: chosen.value.record.services ?? null }) : chosen,
    );
  }
}
