import { chatsContract } from '../../../../shared/contracts/chats.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { AnswerService } from '../services/answer.service';

type Operation = typeof chatsContract.answer;

/** `chats:answer`: responde o pedido que o turno fez. */
export class AnswerHandler implements Handler {
  readonly contract = chatsContract.answer;

  constructor(private readonly service: AnswerService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input));
  }
}
