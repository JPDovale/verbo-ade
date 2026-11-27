import { serversContract } from '../../../../shared/contracts/servers.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { SelectService } from '../services/select.service';

type Operation = typeof serversContract.select;

/** `servers:select`: troca o servidor ativo. */
export class SelectHandler implements Handler {
  readonly contract = serversContract.select;

  constructor(private readonly service: SelectService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input.id);
  }
}
