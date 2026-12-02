import { chatsContract } from '../../../../shared/contracts/chats.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { ConcludeService } from '../services/conclude.service';

type Operation = typeof chatsContract.conclude;

/** `chats:conclude`: marca (ou desmarca) a tarefa de iteração do chat como concluída. */
export class ConcludeHandler implements Handler {
  readonly contract = chatsContract.conclude;

  constructor(private readonly service: ConcludeService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.id, input.concluded));
  }
}
