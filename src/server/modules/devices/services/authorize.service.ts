import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Device } from '../../../../shared/schemas/host.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { PairedRepository } from '../repositories/paired.repository';

/** De quanto em quanto tempo, no máximo, o "visto por último" de uma máquina é gravado. */
const SEEN_EVERY_MS = 60_000;

/**
 * A máquina dona do token, conferido contra o cofre a cada chamada: revogada, ela perde o acesso
 * na hora. O "visto por último" é gravado no máximo uma vez por minuto.
 */
export class AuthorizeService {
  constructor(
    private readonly devices: PairedRepository,
    private readonly clock: ClockProvider,
  ) {}

  execute(token: string): Result<string, AppError> {
    const all = this.devices.all();
    if (!all.ok) return all;
    const owner = all.value.find((device) => {
      const kept = this.devices.token(device.id);
      return kept.ok && kept.value === token;
    });
    if (!owner) return fail({ code: 'unauthorized', message: 'Esta máquina não está pareada.' });
    return this.touch(owner);
  }

  private touch(device: Device): Result<string, AppError> {
    const now = this.clock.now();
    if (!now.ok) return now;
    const last = device.seen === null ? 0 : Date.parse(device.seen);
    if (Date.parse(now.value) - last < SEEN_EVERY_MS) return ok(device.id);
    const saved = this.devices.save({ ...device, seen: now.value });
    return saved.ok ? ok(device.id) : saved;
  }
}
