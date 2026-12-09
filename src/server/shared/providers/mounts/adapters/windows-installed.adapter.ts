import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { MountsProvider } from '../mounts.provider';

/** No Windows o app roda da pasta em que o instalador o pôs: nada fica montado por ele. */
export class WindowsInstalledAdapter extends MountsProvider {
  override reap(): Result<number, AppError> {
    return ok(0);
  }
}
