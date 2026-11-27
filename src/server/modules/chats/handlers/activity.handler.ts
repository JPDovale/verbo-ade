import { chatsContract } from '../../../../shared/contracts/chats.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { ActivityService } from '../services/activity.service';

type Operation = typeof chatsContract.activity;

/** `chats:activity`: o que os chats estão fazendo agora. */
export class ActivityHandler implements Handler {
  readonly contract = chatsContract.activity;

  constructor(private readonly service: ActivityService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
