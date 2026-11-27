import { chatsContract } from '../../../../shared/contracts/chats.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { StopService } from '../services/stop.service';

type Operation = typeof chatsContract.stop;

/** `chats:stop`: interrompe o turno que está rodando. */
export class StopHandler implements Handler {
  readonly contract = chatsContract.stop;

  constructor(private readonly service: StopService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.id));
  }
}
