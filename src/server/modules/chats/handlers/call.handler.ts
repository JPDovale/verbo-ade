import { chatsContract } from '../../../../shared/contracts/chats.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { CreateService } from '../services/create.service';

type Operation = typeof chatsContract.call;

/** `chats:call`: chama uma conversa com um agente ou uma sala (um chat novo que roda como ele). */
export class CallHandler implements Handler {
  readonly contract = chatsContract.call;

  constructor(private readonly service: CreateService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input));
  }
}
