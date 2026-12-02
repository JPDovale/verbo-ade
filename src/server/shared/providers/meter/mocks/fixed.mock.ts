import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { MeterProvider, type Reading } from '../meter.provider';

/** Leituras de mentira: cada líder de grupo gasta o que a spec disse (os outros, nada). */
export class FixedMock extends MeterProvider {
  constructor(private readonly readings: Readonly<Record<number, Reading>> = {}) {
    super();
  }

  override group(leader: number): Result<Reading, AppError> {
    return ok(this.readings[leader] ?? { cpu: 0, memory: 0 });
  }
}
