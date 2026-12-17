import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { FleetProvider } from '../../../shared/providers/fleet/fleet.provider';
import type { DetailsService } from './details.service';

/**
 * Uma rodada da conferência do login das contas (de 5 em 5 minutos, pela montagem): cada máquina
 * conectada pergunta de novo o login das contas de provedor dela; as desconectadas ficam de fora.
 * Devolve as máquinas conferidas.
 */
export class RecheckService {
  constructor(
    private readonly fleet: FleetProvider,
    private readonly details: DetailsService,
  ) {}

  execute(): Result<readonly string[], AppError> {
    const states = this.fleet.states();
    if (!states.ok) return states;
    const connected = states.value
      .filter((machine) => machine.state === 'connected')
      .map((machine) => machine.id);
    connected.forEach((machine) => this.details.execute({ machine, cause: 'recheck' }));
    return ok(connected);
  }
}
