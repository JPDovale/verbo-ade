import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { webGateway } from './src/main/web';

/**
 * O modo web do renderer (`pnpm dev:web`): a interface do app num navegador comum, servida pelo
 * servidor de desenvolvimento do Vite com o gateway que faz o papel do processo principal. Só
 * desenvolvimento: nem o `electron-vite build` nem o electron-builder leem este arquivo. A entrada
 * do build abaixo nunca é construída; ela diz qual é a página deste modo (e o Knip a segue).
 */
export default defineConfig({
  root: resolve(import.meta.dirname, 'src/renderer'),
  clearScreen: false,
  plugins: [react(), tailwindcss(), webGateway(import.meta.dirname)],
  build: { rolldownOptions: { input: resolve(import.meta.dirname, 'src/renderer/web.html') } },
});
