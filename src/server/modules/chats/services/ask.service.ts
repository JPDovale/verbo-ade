import { refusalOf, type Answer, type Ask } from '../../../../shared/schemas/chat.schema';
import type { TurnsRepository } from '../repositories/turns.repository';
import type { DeadlineService } from './deadline.service';

/**
 * Deixa o pedido esperando a pessoa e devolve a resposta dela. Sem turno rodando, ou com ele já
 * interrompido, a negativa na hora. Num turno sem pessoa olhando (`unattended`, o de um gatilho), o
 * pedido é recusado quando o prazo dele passa sem resposta, e o turno segue com a negativa.
 */
export class AskService {
  constructor(
    private readonly turns: TurnsRepository,
    private readonly deadline: DeadlineService,
  ) {}

  execute(chat: string, ask: Ask, unattended = false): Promise<Answer> {
    const held = this.turns.stopped(chat) ? undefined : this.turns.hold(chat, ask);
    if (held === undefined) return Promise.resolve(refusalOf(ask));
    if (unattended)
      this.deadline.execute('unattendedAsk', () => {
        if (this.turns.pending(chat)?.id === held.id)
          this.turns.answer(chat, held.id, refusalOf(ask));
      });
    return held.answer;
  }
}
