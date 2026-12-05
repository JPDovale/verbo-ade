import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Answer } from '../../../../shared/schemas/chat.schema';
import type { TurnsRepository } from '../repositories/turns.repository';
import type { RunsPort } from '../../metrics/public.port';

type InteractionsRepository = Pick<RunsPort, 'humanAnswer'>;

/** Entrega a resposta da pessoa ao pedido que o turno de um chat fez. */
export class AnswerService {
  constructor(
    private readonly turns: TurnsRepository,
    private readonly runs?: InteractionsRepository,
  ) {}

  execute(input: {
    id: string;
    ask: string;
    answer: Answer;
  }): Result<{ id: string; answered: boolean }, AppError> {
    const answered = this.turns.answer(input.id, input.ask, input.answer);
    if (answered) this.runs?.humanAnswer(input.id);
    return ok({ id: input.id, answered });
  }
}
