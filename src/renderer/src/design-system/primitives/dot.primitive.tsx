import type { ReactElement } from 'react';

const TONES = {
  positive: 'text-positive',
  danger: 'text-danger',
  pending: 'animate-pulse text-faint',
  /** Parado: nem no ar, nem esperando. */
  idle: 'text-faint',
  /** As cores dos estados nos gráficos (a legenda ao lado das barras). */
  accent: 'text-accent',
  info: 'text-syntax-property',
  violet: 'text-syntax-keyword',
  amber: 'text-syntax-number',
  track: 'text-line-strong',
  /** O trilho vazio de uma barra (o que ainda está livre). */
  rail: 'text-line',
} as const;

export interface DotProps {
  readonly tone: keyof typeof TONES;
  /** O estado que a cor diz, para quem não a vê (e na dica ao passar o mouse). */
  readonly label: string;
}

/** Um ponto de estado: conectada, desconectada, verificando. */
export function Dot({ tone, label }: DotProps): ReactElement {
  return (
    <svg
      aria-label={label}
      className={`size-2 shrink-0 fill-current ${TONES[tone]}`}
      role="img"
      viewBox="0 0 8 8"
    >
      <title>{label}</title>
      <circle cx="4" cy="4" r="4" />
    </svg>
  );
}
