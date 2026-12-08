import { chatsContract } from '../../../../shared/contracts/chats.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { PullService } from '../services/pull.service';

type Operation = typeof chatsContract.pull;

/** `chats:pull`: o pull request da branch do chat, lido agora no GitHub. */
export class PullHandler implements Handler {
  readonly contract = chatsContract.pull;

  constructor(private readonly service: PullService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input.id);
  }
}
