import { chatsContract } from '../../../../shared/contracts/chats.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { ListService } from '../services/list.service';

type Operation = typeof chatsContract.list;

/** `chats:list`: os chats, do mais novo para o mais antigo. */
export class ListHandler implements Handler {
  readonly contract = chatsContract.list;

  constructor(private readonly service: ListService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
