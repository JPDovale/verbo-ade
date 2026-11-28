import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { BrowserReply } from '../../../../shared/schemas/browser.schema';
import type { RelayRepository } from '../repositories/relay.repository';

/** A resposta da interface a um pedido ao navegador: se alguém ainda esperava por ela. */
export class AnswerService {
  constructor(private readonly relay: RelayRepository) {}

  execute(id: string, reply: BrowserReply): Result<boolean, AppError> {
    return ok(this.relay.answer(id, reply));
  }
}
