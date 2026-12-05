import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { DesktopProvider } from '../desktop.provider';

/**
 * O lugar do app no macOS: o pacote `.app` já traz o nome e o ícone, e o sistema o acha sozinho
 * onde ele estiver; não há atalho para criar.
 */
export class MacosBundleAdapter extends DesktopProvider {
  override register(): Result<boolean, AppError> {
    return ok(false);
  }
}
