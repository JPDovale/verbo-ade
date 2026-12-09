import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { MountsProvider } from '../mounts.provider';

/** No macOS o app roda do bundle instalado em Aplicativos: nada fica montado por ele. */
export class MacosBundleAdapter extends MountsProvider {
  override reap(): Result<number, AppError> {
    return ok(0);
  }
}
