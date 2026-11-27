import type { ReactElement } from 'react';

const TONES = {
  /** Tudo bem. */
  ok: 'fill-positive',
  /** Perto do limite. */
  warning: 'fill-accent',
  /** No limite. */
  limited: 'fill-danger',
  /** Sem como saber. */
  unknown: 'fill-faint',
} as const;

const SIZES = {
  /** Na barra de título, ao lado da marca: curta e fina. */
  mini: 'h-1 w-5',
  /** Num painel: a largura toda. */
  full: 'h-1.5 w-full',
} as const;

export interface MeterProps {
  /** Quanto já foi usado, de 0 a 100. */
  readonly used: number;
  readonly tone: keyof typeof TONES;
  readonly size?: keyof typeof SIZES;
}

/** Uma barra que enche da esquerda para a direita (o uso de uma janela do plano), na cor do estado. */
export function Meter({ used, tone, size = 'full' }: MeterProps): ReactElement {
  const filled = Math.round(Math.min(100, Math.max(0, used)));
  return (
    <svg
      aria-hidden
      className={`shrink-0 rounded-full ${SIZES[size]}`}
      preserveAspectRatio="none"
      viewBox="0 0 100 4"
    >
      <rect className="fill-line-strong" height="4" width="100" />
      <rect className={TONES[tone]} height="4" width={filled} />
    </svg>
  );
}
