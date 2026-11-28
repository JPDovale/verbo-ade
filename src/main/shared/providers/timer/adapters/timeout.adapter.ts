import { setTimeout as pause } from 'node:timers/promises';
import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { TimerProvider } from '../timer.provider';

/** Os timers do Node, sem segurar o processo aberto só por eles. */
export class TimeoutAdapter extends TimerProvider {
  override async sleep(ms: number): Promise<Result<true, AppError>> {
    await pause(ms, undefined, { ref: false });
    return ok(true);
  }
}
