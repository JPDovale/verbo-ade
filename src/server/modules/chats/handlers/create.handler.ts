import { chatsContract } from '../../../../shared/contracts/chats.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { OpenService } from '../services/open.service';

type Operation = typeof chatsContract.create;

/** `chats:create`: um chat novo numa conta e, num projeto, na worktree escolhida. */
export class CreateHandler implements Handler {
  readonly contract = chatsContract.create;

  constructor(private readonly service: OpenService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input));
  }
}
