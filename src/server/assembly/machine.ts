import { UsageHandler } from '../modules/machine/handlers/usage.handler';
import { UsageService } from '../modules/machine/services/usage.service';
import { TreeAdapter } from '../shared/providers/meter/adapters/tree.adapter';
import type { Assembled } from './base';
import { processTree } from './system';

/** A máquina do servidor: o quanto ela gasta. Não expõe nada. */
export function machine(): Assembled<null> {
  return {
    handlers: [new UsageHandler(new UsageService(new TreeAdapter(processTree)))],
    jobs: [],
    exports: null,
  };
}
