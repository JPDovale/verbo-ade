import { chatsContract } from '../../../../shared/contracts/chats.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { AbandonService } from '../services/abandon.service';

type Operation = typeof chatsContract.abandon;

/** `chats:abandon`: abandona ou retoma a tarefa do chat. */
export class AbandonHandler implements Handler {
  readonly contract = chatsContract.abandon;

  constructor(private readonly service: AbandonService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.id, input.abandoned));
  }
}
