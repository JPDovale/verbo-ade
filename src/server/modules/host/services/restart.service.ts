import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { LifecycleProvider } from '../../../shared/providers/lifecycle/lifecycle.provider';
import type { TurnsRepository } from '../../chats/repositories/turns.repository';

/**
 * Reinicia o servidor (para ele carregar o código de uma atualização), só quando nenhum turno está
 * rodando ou esperando a pessoa: um turno não sobrevive ao processo.
 */
export class RestartService {
  constructor(
    private readonly turns: TurnsRepository,
    private readonly lifecycle: LifecycleProvider,
  ) {}

  execute(): Result<{ restarting: boolean }, AppError> {
    const activity = this.turns.activity();
    if (activity.working.length > 0 || activity.asking.length > 0) return ok({ restarting: false });
    const restarted = this.lifecycle.restart();
    return restarted.ok ? ok({ restarting: restarted.value }) : restarted;
  }
}
