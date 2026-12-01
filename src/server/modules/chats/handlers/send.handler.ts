import { chatsContract } from '../../../../shared/contracts/chats.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { SendService } from '../services/send.service';
import type { TaskService } from '../services/task.service';

type Operation = typeof chatsContract.send;

/** `chats:send`: manda uma mensagem e espera o turno terminar. */
export class SendHandler implements Handler {
  readonly contract = chatsContract.send;

  constructor(
    private readonly service: SendService,
    private readonly tasks?: TaskService,
  ) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input, this.tasks);
  }
}
