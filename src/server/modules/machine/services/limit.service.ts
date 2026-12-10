import { machineEvents } from '../../../../shared/contracts/machine.contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { MachineLimits } from '../../../../shared/schemas/machine.schema';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';
import type { LimitsRepository } from '../repositories/limits.repository';

/**
 * Grava os limites desta máquina e avisa os clientes (`machine:changed`). As filas andam na hora
 * (quem observa os limites): com mais vagas, quem espera sobe; com menos, o que já roda continua, e
 * os próximos esperam.
 */
export class LimitService {
  constructor(
    private readonly limits: LimitsRepository,
    private readonly transport: TransportProvider,
  ) {}

  execute(limits: MachineLimits): Result<MachineLimits, AppError> {
    const written = this.limits.write(limits);
    if (written.ok) this.transport.publish(machineEvents.changed, {});
    return written;
  }
}
