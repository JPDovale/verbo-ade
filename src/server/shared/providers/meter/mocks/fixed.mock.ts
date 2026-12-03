import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { MeterProvider, type Machine, type Reading } from '../meter.provider';

/**
 * Leituras de mentira: cada líder de grupo gasta o que a spec disse (os outros, nada), numa máquina
 * do tamanho dado (sem tamanho, um núcleo e 1 GB) que gasta, inteira, o que a spec disse (sem nada
 * dito, nada).
 */
export class FixedMock extends MeterProvider {
  constructor(
    private readonly readings: Readonly<Record<number, Reading>> = {},
    private readonly size: Machine = { cores: 1, memory: 1024 ** 3 },
    private readonly whole: Reading = { cpu: 0, memory: 0 },
  ) {
    super();
  }

  override group(leader: number): Result<Reading, AppError> {
    return ok(this.readings[leader] ?? { cpu: 0, memory: 0 });
  }

  override machine(): Result<Machine, AppError> {
    return ok(this.size);
  }

  override load(): Result<Reading, AppError> {
    return ok(this.whole);
  }
}
