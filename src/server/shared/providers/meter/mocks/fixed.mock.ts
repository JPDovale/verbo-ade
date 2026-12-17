import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { MeterProvider, type Machine, type Reading, type Volume } from '../meter.provider';

/**
 * Leituras de mentira: cada líder de grupo gasta o que a spec disse (os outros, nada), numa máquina
 * do tamanho dado (sem tamanho, um núcleo e 1 GB) que gasta, inteira, o que a spec disse (sem nada
 * dito, nada). Os discos são os das pastas que a spec deu (uma leitura, ou o erro dela); uma pasta
 * que ela não deu não se lê.
 */
export class FixedMock extends MeterProvider {
  constructor(
    private readonly readings: Readonly<Record<number, Reading>> = {},
    private readonly size: Machine = { cores: 1, memory: 1024 ** 3 },
    private readonly whole: Reading = { cpu: 0, memory: 0 },
    private readonly volumes: Readonly<Record<string, Result<Volume, AppError>>> = {},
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

  override volume(path: string): Promise<Result<Volume, AppError>> {
    return Promise.resolve(
      this.volumes[path] ?? fail({ code: 'disk-unreadable', message: `Sem disco em ${path}.` }),
    );
  }
}
