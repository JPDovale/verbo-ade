import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { TurnsRepository } from '../repositories/turns.repository';
import type { IteratingPort, RunsPort } from '../../metrics/public.port';

/** A tarefa de iteração da conversa: se ela itera e marcar a tarefa como concluída. */
interface IterationsPort {
  readonly runs: Pick<RunsPort, 'conclude'>;
  readonly iterating: IteratingPort;
}

const NOT_ITERATING = {
  code: 'not-iterating',
  message: 'Esta conversa não itera numa worktree: não há tarefa de iteração para concluir.',
};

const BUSY = {
  code: 'busy',
  message: 'A tarefa ainda está trabalhando: espere ou interrompa antes de concluí-la.',
};

/**
 * Marca (ou desmarca) como concluída a tarefa de iteração da conversa da pessoa. Quem diz que ela
 * terminou é a pessoa, não o PR: com ele aberto, a iteração continua na mesma tarefa até aqui. O chat
 * fica marcado e, nas métricas, a próxima iteração (ou delegação) dele começa uma tarefa nova; uma
 * mensagem nova tira a marca do chat.
 */
export class ConcludeService {
  constructor(
    private readonly transcripts: TranscriptsRepository,
    private readonly turns: TurnsRepository,
    private readonly iterations: IterationsPort,
    private readonly clock: ClockProvider,
  ) {}

  execute(id: string, concluded: boolean): Result<{ id: string; concluded: boolean }, AppError> {
    const chat = this.transcripts.read(id);
    if (!chat.ok) return chat;
    if (!this.iterations.iterating.execute(chat.value)) return fail(NOT_ITERATING);
    if (this.turns.isRunning(id)) return fail(BUSY);
    const now = this.clock.now();
    if (!now.ok) return now;
    const marked = this.iterations.runs.conclude(id, concluded);
    if (!marked.ok) return marked;
    const saved = this.transcripts.patch(id, (current) => {
      const { concludedAt: _concluded, ...rest } = current;
      return concluded ? { ...rest, concludedAt: now.value } : rest;
    });
    return saved.ok ? ok({ id, concluded }) : saved;
  }
}
