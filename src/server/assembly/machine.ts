import { LimitHandler } from '../modules/machine/handlers/limit.handler';
import { LimitsHandler } from '../modules/machine/handlers/limits.handler';
import { UsageHandler } from '../modules/machine/handlers/usage.handler';
import { LimitsRepository } from '../modules/machine/repositories/limits.repository';
import { LimitService } from '../modules/machine/services/limit.service';
import { LimitsService } from '../modules/machine/services/limits.service';
import { UsageService } from '../modules/machine/services/usage.service';
import { TreeAdapter } from '../shared/providers/meter/adapters/tree.adapter';
import type { Assembled, Base } from './base';
import { processTree } from './system';

/** O que a máquina expõe às filas: os limites dela (um só, com quem avisar quando mudam). */
export interface Machine {
  readonly limits: LimitsRepository;
}

/**
 * A máquina do servidor: o quanto ela gasta e quantos trabalhos rodam nela ao mesmo tempo, somando
 * todos os projetos (o `machine.yaml` da pasta privada).
 */
export function machine(base: Base): Assembled<Machine> {
  const limits = new LimitsRepository(base.documents);
  return {
    handlers: [
      new UsageHandler(new UsageService(new TreeAdapter(processTree))),
      new LimitsHandler(new LimitsService(limits)),
      new LimitHandler(new LimitService(limits, base.transport)),
    ],
    jobs: [],
    exports: { limits },
  };
}
