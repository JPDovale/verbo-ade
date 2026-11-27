import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { WindowProvider } from '../../../shared/providers/window/window.provider';

/** O diálogo do sistema para escolher uma pasta (abrir um projeto): o caminho, ou `null`. */
export class FolderService {
  constructor(private readonly window: WindowProvider) {}

  execute(title: string): Promise<Result<string | null, AppError>> {
    return this.window.chooseFolder(title);
  }
}
