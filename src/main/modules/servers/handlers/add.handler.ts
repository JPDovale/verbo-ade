import { serversContract } from '../../../../shared/contracts/servers.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { AddService } from '../services/add.service';

type Operation = typeof serversContract.add;

/** `servers:add`: pareia com um servidor remoto. */
export class AddHandler implements Handler {
  readonly contract = serversContract.add;

  constructor(private readonly service: AddService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input);
  }
}
