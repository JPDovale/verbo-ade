import type { PlansRepository } from './repositories/plans.repository';

/** As salas, só para ler: a lista e uma sala. */
export type PlansPort = Pick<PlansRepository, 'list' | 'read'>;
