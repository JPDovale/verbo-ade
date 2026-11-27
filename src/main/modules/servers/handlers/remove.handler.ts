import { serversContract } from '../../../../shared/contracts/servers.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { RemoveService } from '../services/remove.service';

type Operation = typeof serversContract.remove;

/** `servers:remove`: esquece um servidor remoto. */
export class RemoveHandler implements Handler {
  readonly contract = serversContract.remove;

  constructor(private readonly service: RemoveService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input.id);
  }
}
