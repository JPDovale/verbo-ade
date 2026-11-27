import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { TurnsRepository } from '../repositories/turns.repository';

/** Interrompe o turno do chat; o `send` que o esperava termina e grava o fim do turno. */
export class StopService {
  constructor(private readonly turns: TurnsRepository) {}

  execute(id: string): Result<{ id: string; stopped: boolean }, AppError> {
    return ok({ id, stopped: this.turns.stop(id) });
  }
}
