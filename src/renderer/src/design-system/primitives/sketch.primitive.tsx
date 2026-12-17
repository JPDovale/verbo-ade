import type { ReactElement } from 'react';

/**
 * O esboço de um item da barra de status que ainda está chegando (os limites, o uso das contas): um
 * bloco apagado, que pulsa devagar, no lugar dele, para a barra não ficar vazia e encher de novo. Fica
 * fora da árvore de acessibilidade: não há o que ler.
 */
export function Sketch(): ReactElement {
  return (
    <span
      aria-hidden
      className="h-2.5 w-16 shrink-0 rounded-full bg-line motion-safe:animate-pulse"
    />
  );
}
