import type { TurnsRepository } from '../repositories/turns.repository';
import type { DeadlineService } from './deadline.service';
import type { StopService } from './stop.service';

/**
 * Marca o chat como ocupado por um turno novo; `false` quando ele já tem um rodando. Um turno que
 * passa do prazo é interrompido, com o prazo anotado (o fim do turno conta qual passou).
 */
export class OccupyService {
  constructor(
    private readonly turns: TurnsRepository,
    private readonly deadline: DeadlineService,
    private readonly stop: StopService,
  ) {}

  execute(chat: string): boolean {
    const turn = this.turns.start(chat);
    if (turn === undefined) return false;
    this.deadline.execute('turn', (ms) => {
      if (this.turns.turnOf(chat) !== turn) return;
      this.turns.late(chat, ms);
      this.stop.execute(chat);
    });
    return true;
  }
}
