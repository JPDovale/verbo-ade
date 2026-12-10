import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { defineConfig } from 'electron-vite';

/** O servidor do renderer: a porta do sandbox, quando há uma; senão, uma livre. */
function rendererServer(port: string | undefined): { port: number; strictPort: boolean } {
  return port === undefined
    ? { port: 0, strictPort: false }
    : { port: Number(port), strictPort: true };
}

export default defineConfig({
  main: {
    build: {
      rollupOptions: {
        // O processo principal (a janela) e o servidor (Node puro, roda sem a janela) saem juntos
        // em out/main: o app sobe o servidor com o próprio binário em modo Node.
        input: {
          index: resolve(import.meta.dirname, 'src/main/index.ts'),
          server: resolve(import.meta.dirname, 'src/server/index.ts'),
        },
      },
    },
  },
  preload: {},
  renderer: {
    plugins: [react(), tailwindcss()],
    // Porta 0: o sistema dá uma porta livre a cada `pnpm dev` (nada de brigar pela 5173). O
    // electron-vite passa a URL de verdade ao processo principal (ELECTRON_RENDERER_URL). Num
    // sandbox, RENDERER_PORT fixa a porta dele (a que o Verbo confere), e ocupada é erro.
    server: rendererServer(process.env['RENDERER_PORT']),
  },
});
