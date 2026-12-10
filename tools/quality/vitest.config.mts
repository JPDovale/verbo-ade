import { defineConfig } from 'vitest/config';

/**
 * As specs da ferramenta: muitas sobem git, tsc, Knip ou o Vitest de verdade, e rodam em paralelo.
 * Com a máquina ocupada, os 5 s padrão do Vitest não bastam.
 */
export default defineConfig({
  test: {
    include: ['src/**/*.spec.ts'],
    testTimeout: 30_000,
    /** Como no app: metade dos threads; `VITEST_MAX_WORKERS` (a fila de testes) vence este valor. */
    maxWorkers: '50%',
  },
});
