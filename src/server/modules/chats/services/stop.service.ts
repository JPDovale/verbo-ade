import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import { refusalOf } from '../../../../shared/schemas/chat.schema';
import type { TurnsRepository } from '../repositories/turns.repository';

/**
 * Interrompe o turno do chat: o pedido que esperava a pessoa recebe a negativa, o turno para (o
 * `send` que o esperava termina e grava o fim) e os turnos que o seguem (os dos subagentes que ele
 * chamou) param junto. `stopped` é `false` quando nenhum turno rodava.
 */
export class StopService {
  constructor(private readonly turns: TurnsRepository) {}

  execute(id: string): Result<{ id: string; stopped: boolean }, AppError> {
    return ok({ id, stopped: this.stop(id) });
  }

  private stop(chat: string): boolean {
    if (!this.turns.isRunning(chat)) return false;
    const waiting = this.turns.pending(chat);
    if (waiting) this.turns.answer(chat, waiting.id, refusalOf(waiting.ask));
    this.turns.halt(chat);
    for (const follower of this.turns.followers(chat)) this.stop(follower);
    return true;
  }
}
