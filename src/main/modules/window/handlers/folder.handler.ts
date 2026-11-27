import { windowContract } from '../../../../shared/contracts/window.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { FolderService } from '../services/folder.service';

type Operation = typeof windowContract.folder;

/** `window:folder`: o diálogo do sistema para escolher uma pasta. */
export class FolderHandler implements Handler {
  readonly contract = windowContract.folder;

  constructor(private readonly service: FolderService) {}

  async handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const chosen = await this.service.execute(input.title);
    return chosen.ok ? ok({ path: chosen.value }) : chosen;
  }
}
