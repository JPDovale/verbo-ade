import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Trigger } from '../../../../shared/schemas/trigger.schema';
import type { TurnsRepository } from '../../chats/repositories/turns.repository';
import type { StateRepository } from '../repositories/state.repository';

/** As execuções de um gatilho nesta máquina (a mais nova primeiro) e se o chat da última ainda roda. */
export class RunsService {
  constructor(
    private readonly state: StateRepository,
    private readonly turns: TurnsRepository,
  ) {}

  execute(project: string, slug: string): Result<Pick<Trigger, 'running' | 'runs'>, AppError> {
    const state = this.state.read(project, slug);
    if (!state.ok) return state;
    const runs = state.value?.runs ?? [];
    const last = runs[0]?.chat ?? null;
    return ok({ running: last !== null && this.turns.isRunning(last), runs: [...runs] });
  }
}
