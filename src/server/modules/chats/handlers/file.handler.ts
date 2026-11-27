import { chatsContract } from '../../../../shared/contracts/chats.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { FileService } from '../services/file.service';

type Operation = typeof chatsContract.file;

/** `chats:file`: uma imagem ou a saída de um comando do chat. */
export class FileHandler implements Handler {
  readonly contract = chatsContract.file;

  constructor(private readonly service: FileService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input));
  }
}
