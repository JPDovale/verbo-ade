import type { ReactElement } from 'react';

/** As cores dos estados nos gráficos (as mesmas da legenda, no Dot). */
const TONES = {
  positive: 'fill-positive',
  danger: 'fill-danger',
  accent: 'fill-accent',
  info: 'fill-syntax-property',
  violet: 'fill-syntax-keyword',
  amber: 'fill-syntax-number',
  idle: 'fill-faint',
  track: 'fill-line-strong',
  /** Um espaço vazio (o tempo antes de uma chamada começar, numa linha do tempo). */
  none: 'fill-none',
} as const;

export type ChartTone = keyof typeof TONES;

const SIZES = {
  /** Fina, na largura toda (uma linha de lista). */
  thin: 'h-1.5 w-full',
  /** Uma barra de gráfico, mais grossa, na largura toda. */
  bar: 'h-2.5 w-full',
  /** Curta, ao lado de um texto numa linha (quanto uma execução durou perto da mais longa). */
  mini: 'h-1 w-16',
} as const;

/** A largura do desenho: as partes se medem nela, e o espaço entre elas também. */
const WIDTH = 1000;
const GAP = 6;

export interface ProportionPart {
  readonly value: number;
  readonly tone: ChartTone;
}

export interface ProportionProps {
  /** As partes, da esquerda para a direita. */
  readonly parts: readonly ProportionPart[];
  /** O total da barra inteira (sem ele, a soma das partes). O que sobra fica no trilho. */
  readonly max?: number;
  /** O que a barra mostra, com os números, para quem não a vê (e na dica). */
  readonly label: string;
  readonly size?: keyof typeof SIZES;
}

/**
 * Uma barra horizontal dividida em partes proporcionais aos valores (os desfechos dos PRs, os
 * tokens de um agente), separadas por um respiro; com `max`, o que falta até ele é o trilho.
 */
export function Proportion({ parts, max, label, size = 'thin' }: ProportionProps): ReactElement {
  const sum = parts.reduce((total, part) => total + Math.max(0, part.value), 0);
  const total = Math.max(max ?? 0, sum);
  const scale = total === 0 ? 0 : WIDTH / total;
  const drawn = parts.flatMap((part, index) => {
    const start = parts.slice(0, index).reduce((at, one) => at + Math.max(0, one.value), 0);
    const width = Math.max(0, part.value) * scale;
    if (width === 0) return [];
    const after = parts[index - 1]?.tone;
    const gap = start === 0 || part.tone === 'none' || after === 'none' ? 0 : GAP;
    return [{ key: index, x: start * scale + gap, width: Math.max(1, width - gap), part }];
  });
  return (
    <svg
      aria-label={label}
      className={`shrink-0 overflow-hidden rounded-full ${SIZES[size]}`}
      preserveAspectRatio="none"
      role="img"
      viewBox={`0 0 ${String(WIDTH)} 10`}
    >
      <title>{label}</title>
      <rect className="fill-line" height="10" width={WIDTH} />
      {drawn.map(({ key, x, width, part }) => (
        <rect className={TONES[part.tone]} height="10" key={key} width={width} x={x} />
      ))}
    </svg>
  );
}
