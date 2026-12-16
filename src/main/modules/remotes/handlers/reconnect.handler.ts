import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { ReconnectService } from '../services/reconnect.service';

type Operation = typeof remotesContract.reconnect;

/** `remotes:reconnect`: tenta de novo, agora, a conexão com uma máquina remota. */
export class ReconnectHandler implements Handler {
  readonly contract = remotesContract.reconnect;

  constructor(private readonly service: ReconnectService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.machine));
  }
}
