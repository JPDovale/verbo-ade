import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import { configDefaults, defineConfig } from 'vitest/config';

/** As specs `browser` do renderer: as únicas que rodam num navegador de verdade. */
const BROWSER_SPECS = 'src/renderer/**/*.browser.unit.spec.tsx';

/**
 * As specs do processo principal, do servidor e do shared rodam em Node; as do renderer, num DOM
 * (happy-dom); as da categoria `browser`, num Chromium headless (o Playwright), com os tokens e o
 * Tailwind de verdade, para medir as caixas do layout.
 */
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
          exclude: [...configDefaults.exclude, BROWSER_SPECS],
        },
      },
      {
        plugins: [react(), tailwindcss()],
        test: {
          name: 'browser',
          include: [BROWSER_SPECS],
          /** O CSS do app, carregado pelo projeto (a spec não importa CSS): os tokens, o Tailwind e as fontes. */
          setupFiles: ['src/renderer/src/design-system/tokens.css'],
          browser: {
            enabled: true,
            provider: playwright(),
            headless: true,
            /** A janela de tamanho fixo: as caixas medidas não dependem da tela de quem roda. */
            viewport: { width: 1280, height: 800 },
            instances: [{ browser: 'chromium' }],
            /** Sem a foto da tela na falha: ela ficaria na pasta do repositório (`.vitest`). */
            screenshotFailures: false,
          },
        },
      },
    ],
  },
});
