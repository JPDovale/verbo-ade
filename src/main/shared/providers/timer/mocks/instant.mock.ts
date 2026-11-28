import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { TimerProvider } from '../timer.provider';

/** Uma espera que acaba na hora e anota quanto pediram. */
export class InstantMock extends TimerProvider {
  readonly sleeps: number[] = [];

  override sleep(ms: number): Promise<Result<true, AppError>> {
    this.sleeps.push(ms);
    return Promise.resolve(ok(true));
  }
}
