import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vitest.config.mts';

/**
 * A mutação roda sem as specs `e2e`: elas sobem programas de verdade (tsc, Knip, Stryker, Vitest) e
 * levariam segundos por mutante. A lógica que elas exercitam mora em módulos `unit`, mutados.
 */
export default mergeConfig(
  base,
  defineConfig({ test: { exclude: ['**/node_modules/**', 'src/**/*.e2e.spec.ts'] } }),
);
