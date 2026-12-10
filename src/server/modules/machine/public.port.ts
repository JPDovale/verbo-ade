import type { LimitsRepository } from './repositories/limits.repository';

/**
 * Os limites desta máquina, para as filas: um limite por tipo (sem ele, `null`) e quem avisar quando
 * eles mudam (para as filas andarem).
 */
export type LimitsPort = Pick<LimitsRepository, 'limit' | 'watch'>;
