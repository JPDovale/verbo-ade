import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/** As specs do processo principal, do servidor e do shared rodam em Node; as do renderer, num DOM (happy-dom). */
export default defineConfig({
  test: {
    /**
     * Metade dos threads da máquina, em vez do padrão do Vitest (todos menos um): os agentes rodam até
     * dois comandos pesados ao mesmo tempo, e cada um fica com a sua metade. A fila de testes fixa o
     * número em `VITEST_MAX_WORKERS` (`.verbo/tests.env`), que vence este valor.
     */
    maxWorkers: '50%',
    projects: [
      {
        test: {
          name: 'node',
          environment: 'node',
          include: ['src/main/**/*.spec.ts', 'src/server/**/*.spec.ts', 'src/shared/**/*.spec.ts'],
        },
      },
      {
        plugins: [react()],
        test: {
          name: 'dom',
          environment: 'happy-dom',
          include: ['src/renderer/**/*.spec.ts', 'src/renderer/**/*.spec.tsx'],
        },
      },
    ],
  },
});
