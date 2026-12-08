import type { ReactElement } from 'react';

/** As larguras dos títulos, uma por linha e em ciclo, para o esboço não parecer uma grade. */
const TITLES = ['w-40', 'w-28', 'w-48', 'w-32', 'w-44'] as const;

/** As larguras das linhas de baixo, no mesmo ciclo. */
const DETAILS = ['w-24', 'w-32', 'w-20', 'w-28', 'w-16'] as const;

export interface SkeletonProps {
  /** Quantas linhas, do tamanho de uma conversa na barra (o rosto, o título e a linha de baixo). */
  readonly rows: number;
  /** Com o cabeçalho de um grupo em cima (o nome de um projeto) e o espaço de um grupo em volta. */
  readonly heading?: boolean;
}

/** Uma linha do esboço, com as mesmas medidas de uma conversa na barra (NavItem `cozy`). */
function Row({ index }: { readonly index: number }): ReactElement {
  return (
    <span className="flex h-11 shrink-0 items-center gap-3 px-2.5">
      <span className="flex size-8 shrink-0 items-center justify-center">
        <span className="size-7 rounded-full bg-line" />
      </span>
      <span className="flex min-w-0 flex-col gap-2">
        <span className={`h-3 rounded-full bg-line ${TITLES[index % TITLES.length]}`} />
        <span className={`h-2 rounded-full bg-line ${DETAILS[index % DETAILS.length]}`} />
      </span>
    </span>
  );
}

/**
 * O esboço do que ainda está chegando na barra lateral: blocos apagados, que pulsam devagar, nas
 * medidas do que vai ocupar o lugar deles (o cabeçalho de um grupo e os chats), para nada pular quando
 * chegar. Fica fora da árvore de acessibilidade: não há o que ler.
 */
export function Skeleton({ rows, heading = false }: SkeletonProps): ReactElement {
  const lines = Array.from({ length: rows }, (_, index) => <Row index={index} key={index} />);
  return (
    <span
      aria-hidden
      className={`flex flex-col motion-safe:animate-pulse ${heading ? 'gap-2 px-2 py-1.5' : 'gap-1'}`}
    >
      {heading && (
        <span className="flex h-8 items-center px-2.5">
          <span className="h-2.5 w-24 rounded-full bg-line" />
        </span>
      )}
      {heading ? <span className="flex flex-col gap-1">{lines}</span> : lines}
    </span>
  );
}
