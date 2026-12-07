import { chatsContract } from '../../../../shared/contracts/chats.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { SteerService } from '../services/steer.service';

type Operation = typeof chatsContract.steer;

/** `chats:steer`: leva uma mensagem ao turno que está rodando, sem esperar ele terminar. */
export class SteerHandler implements Handler {
  readonly contract = chatsContract.steer;

  constructor(private readonly service: SteerService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input);
  }
}
