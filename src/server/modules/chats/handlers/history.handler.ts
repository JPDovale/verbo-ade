import { chatsContract } from '../../../../shared/contracts/chats.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { HistoryService } from '../services/history.service';

type Operation = typeof chatsContract.history;

/** `chats:history`: o chat e o histórico (desde `after`, quando dado), lidos do disco. */
export class HistoryHandler implements Handler {
  readonly contract = chatsContract.history;

  constructor(private readonly service: HistoryService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.id, input.after));
  }
}
