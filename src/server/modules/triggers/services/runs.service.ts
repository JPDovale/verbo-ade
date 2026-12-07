import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Trigger } from '../../../../shared/schemas/trigger.schema';
import type { StateRepository } from '../repositories/state.repository';
import type { TurnsPort } from '../../chats/public.port';

/**
 * As execuções de um gatilho nesta máquina (a mais nova primeiro) e se o chat de alguma delas roda:
 * a conversa de uma execução antiga, em que a pessoa escreveu, também ocupa o gatilho.
 */
export class RunsService {
  constructor(
    private readonly state: StateRepository,
    private readonly turns: TurnsPort,
  ) {}

  execute(project: string, slug: string): Result<Pick<Trigger, 'running' | 'runs'>, AppError> {
    const state = this.state.read(project, slug);
    if (!state.ok) return state;
    const runs = state.value?.runs ?? [];
    const running = runs.some((run) => run.chat !== null && this.turns.isRunning(run.chat));
    return ok({ running, runs: [...runs] });
  }
}
