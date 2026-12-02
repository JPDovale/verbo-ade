import type { ReactElement, ReactNode } from 'react';
import { HoverCard } from './hover-card.primitive';

/** As cores das barras (as mesmas dos gráficos e da legenda, no Dot). */
const TONES = {
  info: 'fill-syntax-property',
  violet: 'fill-syntax-keyword',
  amber: 'fill-syntax-number',
  positive: 'fill-positive',
  accent: 'fill-accent',
  danger: 'fill-danger',
} as const;

/** Uma barra: quanto dela está cheio (de 0 a 100) e a cor. */
interface Level {
  readonly key: string;
  readonly value: number;
  readonly tone: keyof typeof TONES;
}

export interface LevelsProps {
  /** As barras, da esquerda para a direita. */
  readonly levels: readonly Level[];
  /** O que as barras mostram, com os números, para quem não as vê. */
  readonly label: string;
  /** O que aparece ao passar o mouse (ou com o foco): os números, com a legenda. */
  readonly tip: ReactNode;
}

/** O mínimo aceso de uma barra com algo: um pouco de uso não some no trilho. */
const LEAST = 8;

/**
 * Barras curtas em pé, lado a lado, cada uma na sua cor, que enchem de baixo para cima (o uso de
 * agora de alguma coisa, em porcentagem): cabem numa linha ao lado de um texto. Passar o mouse ou
 * focar mostra a dica com os números.
 */
export function Levels({ levels, label, tip }: LevelsProps): ReactElement {
  return (
    <HoverCard content={tip}>
      <button
        aria-label={label}
        className="flex h-5 shrink-0 items-center gap-0.5 rounded-md px-1 outline-none transition-colors hover:bg-line focus-visible:bg-line"
        type="button"
      >
        {levels.map(({ key, value, tone }) => {
          const clamped = Math.min(100, Math.max(0, value));
          const filled = clamped === 0 ? 0 : Math.max(LEAST, Math.round(clamped));
          return (
            <svg
              aria-hidden
              className="h-3.5 w-1 shrink-0 overflow-hidden rounded-full"
              key={key}
              preserveAspectRatio="none"
              viewBox="0 0 4 100"
            >
              <rect className="fill-line-strong" height="100" width="4" />
              <rect className={TONES[tone]} height={filled} width="4" y={100 - filled} />
            </svg>
          );
        })}
      </button>
    </HoverCard>
  );
}
