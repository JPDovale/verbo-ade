import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/** As specs do processo principal, do servidor e do shared rodam em Node; as do renderer, num DOM (happy-dom). */
export default defineConfig({
  test: {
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
