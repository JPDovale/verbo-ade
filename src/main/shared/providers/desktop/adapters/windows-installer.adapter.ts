import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { DesktopProvider } from '../desktop.provider';

/**
 * O lugar do app no Windows: o instalador cria o atalho do menu Iniciar (com o ícone e o id da
 * janela); não há o que fazer depois dele.
 */
export class WindowsInstallerAdapter extends DesktopProvider {
  override register(): Result<boolean, AppError> {
    return ok(false);
  }
}
