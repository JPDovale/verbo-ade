import type { ReactElement } from 'react';

/** A estrela do Verbo ADE, no quadro 32×32 do desenho original. */
const STAR = 'M15 1 Q16.1 9.85 25 10.5 Q17.6 13.47 15 31 Q12.86 15.07 7 16.5 Q14.09 10.52 15 1 Z';

const SIZES = {
  small: 'size-4',
  /** A marca em destaque (as boas-vindas). */
  hero: 'size-20',
} as const;

export interface EmblemProps {
  /** O nome do app, para quem não vê a marca. */
  readonly description: string;
  readonly size: keyof typeof SIZES;
}

/**
 * A marca do Verbo ADE, pintada na cor do texto do tema: clara no escuro, escura no claro (o arquivo
 * dela, de cor fixa, sumia no tema claro).
 */
export function Emblem({ description, size }: EmblemProps): ReactElement {
  return (
    <svg
      aria-label={description}
      className={`shrink-0 fill-current text-text ${SIZES[size]}`}
      role="img"
      viewBox="0 0 32 32"
    >
      <path d={STAR} />
    </svg>
  );
}
