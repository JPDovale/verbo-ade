import { chatsContract } from '../../../../shared/contracts/chats.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { ArchiveService } from '../services/archive.service';

type Operation = typeof chatsContract.archive;

/** `chats:archive`: arquiva ou desarquiva o chat e os que ele delegou. */
export class ArchiveHandler implements Handler {
  readonly contract = chatsContract.archive;

  constructor(private readonly service: ArchiveService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.id, input.archived));
  }
}
