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
  /** Na barra de status, ao lado do nome de um uso: em pé, fina e baixa, enchendo de baixo para cima. */
  upright: 'h-3.5 w-1',
} as const;

export interface MeterProps {
  /** Quanto já foi usado, de 0 a 100. */
  readonly used: number;
  readonly tone: keyof typeof TONES;
  readonly size?: keyof typeof SIZES;
}

/**
 * Uma barra que enche da esquerda para a direita (o uso de uma janela do plano), na cor do estado; a
 * em pé (`upright`) enche de baixo para cima.
 */
export function Meter({ used, tone, size = 'full' }: MeterProps): ReactElement {
  const filled = Math.round(Math.min(100, Math.max(0, used)));
  if (size === 'upright')
    return (
      <svg
        aria-hidden
        className={`shrink-0 rounded-full ${SIZES[size]}`}
        preserveAspectRatio="none"
        viewBox="0 0 4 100"
      >
        <rect className="fill-line-strong" height="100" width="4" />
        <rect className={TONES[tone]} height={filled} width="4" y={100 - filled} />
      </svg>
    );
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
