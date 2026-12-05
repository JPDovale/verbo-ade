import { chatsContract } from '../../../../shared/contracts/chats.contract';
import type { OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { StatusesService } from '../services/statuses.service';

type Operation = typeof chatsContract.statuses;

/** `chats:statuses`: o estado de cada conversa, pronto para a barra e a aba mostrarem. */
export class StatusesHandler implements Handler {
  readonly contract = chatsContract.statuses;

  constructor(private readonly service: StatusesService) {}

  handle(): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
