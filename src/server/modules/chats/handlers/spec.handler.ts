import { chatsContract } from '../../../../shared/contracts/chats.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { SpecService } from '../services/spec.service';

type Operation = typeof chatsContract.spec;

/** `chats:spec`: a spec da execução do chat, numa versão. */
export class SpecHandler implements Handler {
  readonly contract = chatsContract.spec;

  constructor(private readonly service: SpecService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input));
  }
}
