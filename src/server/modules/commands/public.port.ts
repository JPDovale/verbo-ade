import type { GateService } from './services/gate.service';

/** O portão da fila de comandos que cada turno recebe. */
export type GatePort = Pick<GateService, 'execute'>;
