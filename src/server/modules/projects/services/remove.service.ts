import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { OpenedRepository } from '../repositories/opened.repository';

/** Fecha um projeto nesta máquina: ele sai da lista, e a `.verbo` dele fica como está. */
export class RemoveService {
  constructor(private readonly opened: OpenedRepository) {}

  execute(path: string): Result<string, AppError> {
    const removed = this.opened.remove(path);
    return removed.ok ? ok(path) : removed;
  }
}
