import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { FleetProvider } from '../../../shared/providers/fleet/fleet.provider';

/**
 * Põe em foco a máquina do contexto escolhido: é ela que recebe as chamadas da interface daqui em
 * diante. A frota avisa a mudança, e as janelas releem o que mostram.
 */
export class FocusService {
  constructor(private readonly fleet: FleetProvider) {}

  execute(machine: string): Result<{ machine: string }, AppError> {
    const focused = this.fleet.focus(machine);
    return focused.ok ? ok({ machine: focused.value }) : focused;
  }
}
