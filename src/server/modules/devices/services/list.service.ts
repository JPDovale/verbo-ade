import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Device } from '../../../../shared/schemas/host.schema';
import type { PairedRepository } from '../repositories/paired.repository';

/** As máquinas pareadas, da mais antiga para a mais nova. */
export class ListService {
  constructor(private readonly devices: PairedRepository) {}

  execute(): Result<{ devices: Device[] }, AppError> {
    const all = this.devices.all();
    if (!all.ok) return all;
    return ok({
      devices: all.value.toSorted((one, other) => one.paired.localeCompare(other.paired)),
    });
  }
}
