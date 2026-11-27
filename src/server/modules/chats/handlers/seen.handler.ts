import { chatsContract } from '../../../../shared/contracts/chats.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { SeenService } from '../services/seen.service';

type Operation = typeof chatsContract.seen;

/** `chats:seen`: a pessoa viu o chat. */
export class SeenHandler implements Handler {
  readonly contract = chatsContract.seen;

  constructor(private readonly service: SeenService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.id));
  }
}
