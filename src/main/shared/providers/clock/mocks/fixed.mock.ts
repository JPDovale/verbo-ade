import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { ClockProvider } from '../clock.provider';

/** Um relógio parado numa hora e uma sequência previsível de sufixos (`t1`, `t2`…). */
export class FixedMock extends ClockProvider {
  private issued = 0;

  constructor(private readonly instant = '2026-11-26T12:00:00.000Z') {
    super();
  }

  override now(): Result<string, AppError> {
    return ok(this.instant);
  }

  override token(): Result<string, AppError> {
    this.issued += 1;
    return ok(`t${this.issued}`);
  }
}
