import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { webGateway } from './src/main/web';

/**
 * O modo web do renderer (`pnpm dev:web`): a interface do app num navegador comum, servida pelo
 * servidor de desenvolvimento do Vite com o gateway que faz o papel do processo principal. Só
 * desenvolvimento: o `electron-vite build` não lê este arquivo, e o `electron-builder.yml` o exclui
 * do app, junto com o build dele (`out/web`). O build
 * abaixo só roda na medição de desempenho (`.verbo/desempenho/producao.sh`, que o serve pelo `vite
 * preview` com o mesmo gateway): a página deste modo (o Knip a segue) sai em `out/web`, uma pasta só
 * dela, sem esvaziar o resto de `out` (o servidor que o gateway sobe e o renderer do app). Sem
 * minificar, como o `electron-vite build` faz com o renderer do app: o que se mede é o que o app leva.
 */
export default defineConfig({
  root: resolve(import.meta.dirname, 'src/renderer'),
  clearScreen: false,
  plugins: [react(), tailwindcss(), webGateway(import.meta.dirname)],
  build: {
    outDir: resolve(import.meta.dirname, 'out/web'),
    emptyOutDir: true,
    minify: false,
    rolldownOptions: { input: resolve(import.meta.dirname, 'src/renderer/web.html') },
  },
});
