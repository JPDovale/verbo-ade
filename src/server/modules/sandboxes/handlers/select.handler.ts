import { sandboxesContract } from '../../../../shared/contracts/sandboxes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ChoiceService } from '../services/choice.service';

type Operation = typeof sandboxesContract.select;

/**
 * `sandboxes:select`: o que sobe na próxima subida do sandbox: os serviços dos composes e as portas
 * com comando próprio (o que não vier fica como estava).
 */
export class SelectHandler implements Handler {
  readonly contract = sandboxesContract.select;

  constructor(private readonly service: ChoiceService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const record = this.service.execute(input.id, input);
    return Promise.resolve(
      record.ok
        ? ok({
            id: input.id,
            services: record.value.services ?? null,
            apps: record.value.apps ?? null,
          })
        : record,
    );
  }
}
