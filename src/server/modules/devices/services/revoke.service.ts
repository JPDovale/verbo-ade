import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { PairedRepository } from '../repositories/paired.repository';

/** Revoga uma máquina: ela sai da lista e o token dela some do cofre (vale na próxima chamada). */
export class RevokeService {
  constructor(private readonly devices: PairedRepository) {}

  execute(id: string): Result<{ id: string }, AppError> {
    const removed = this.devices.remove(id);
    return removed.ok ? ok({ id }) : removed;
  }
}
