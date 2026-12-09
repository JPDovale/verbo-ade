import type { ReactElement } from 'react';

/**
 * A imagem de fundo do app: cobre a janela inteira, presa atrás de tudo e meio apagada sobre a cor
 * do tema (escurece no tema escuro, clareia no claro), para o texto que fica direto no fundo (a
 * barra lateral, as barras) continuar legível. É o que o vidro das janelas deixa ver.
 */
export function Wallpaper({ source }: { readonly source: string }): ReactElement {
  return (
    <img
      alt=""
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 size-full object-cover opacity-55 select-none"
      draggable={false}
      src={source}
    />
  );
}
