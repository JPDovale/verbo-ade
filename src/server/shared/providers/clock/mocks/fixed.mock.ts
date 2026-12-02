import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { ClockProvider } from '../clock.provider';

/**
 * Um relógio parado numa hora (que a spec muda com `set`) e uma sequência previsível de sufixos (`t1`,
 * `t2`…). As esperas só acabam quando a spec manda (`elapse`), todas de uma vez; `sleeps` anota
 * quanto cada uma pedia.
 */
export class FixedMock extends ClockProvider {
  private issued = 0;
  readonly sleeps: number[] = [];
  private pending: (() => void)[] = [];

  constructor(private instant = '2026-11-26T12:00:00.000Z') {
    super();
  }

  /** Muda a hora de agora. */
  set(instant: string): void {
    this.instant = instant;
  }

  override now(): Result<string, AppError> {
    return ok(this.instant);
  }

  override token(): Result<string, AppError> {
    this.issued += 1;
    return ok(`t${this.issued}`);
  }

  override sleep(ms: number): Promise<Result<true, AppError>> {
    this.sleeps.push(ms);
    return new Promise((done) => {
      this.pending.push(() => done(ok(true)));
    });
  }

  /** Acaba todas as esperas de agora e deixa as promessas delas andarem. */
  async elapse(): Promise<void> {
    const pending = this.pending;
    this.pending = [];
    pending.forEach((wake) => wake());
    await Promise.resolve();
    await Promise.resolve();
  }
}
