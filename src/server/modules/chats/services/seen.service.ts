import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { TurnsRepository } from '../repositories/turns.repository';

/** A pessoa viu o chat: ele deixa de ser não lido. */
export class SeenService {
  constructor(private readonly turns: TurnsRepository) {}

  execute(id: string): Result<{ id: string; seen: boolean }, AppError> {
    return ok({ id, seen: this.turns.seen(id) });
  }
}
