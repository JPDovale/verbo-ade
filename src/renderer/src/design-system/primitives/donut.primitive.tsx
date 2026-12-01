import type { ReactElement, ReactNode } from 'react';
import type { ChartTone, ProportionPart } from './proportion.primitive';

const TONES: Readonly<Record<ChartTone, string>> = {
  positive: 'stroke-positive',
  danger: 'stroke-danger',
  accent: 'stroke-accent',
  info: 'stroke-syntax-property',
  violet: 'stroke-syntax-keyword',
  amber: 'stroke-syntax-number',
  idle: 'stroke-faint',
  track: 'stroke-line-strong',
  none: 'stroke-none',
};

/** O aro mede 100 de volta; entre duas fatias fica um respiro do fundo. */
const RADIUS = 15.9155;
const GAP = 1.2;

/** As fatias já medidas: onde cada uma começa na volta e quanto ocupa (sem o respiro). */
function slices(parts: readonly ProportionPart[]) {
  const shown = parts.filter((part) => part.value > 0);
  const total = shown.reduce((sum, part) => sum + part.value, 0);
  const gap = shown.length > 1 ? GAP : 0;
  let start = 0;
  return shown.map((part, index) => {
    const share = (part.value / total) * 100;
    const length = Math.round(Math.max(0.4, share - gap) * 100) / 100;
    const slice = {
      key: index,
      tone: part.tone,
      start,
      length,
      rest: Math.round((100 - length) * 100) / 100,
    };
    start += share;
    return slice;
  });
}

export interface DonutProps {
  /** As fatias, no sentido do relógio a partir do topo. */
  readonly parts: readonly ProportionPart[];
  /** O que a rosca mostra, com os números, para quem não a vê. */
  readonly label: string;
  /** O que fica no meio (o total, em destaque). */
  readonly children?: ReactNode;
}

/**
 * Uma rosca: cada parte é uma fatia do aro, do topo no sentido do relógio, com um respiro entre elas,
 * e o meio livre para o número que resume o todo. Sem nada a mostrar, fica só o aro apagado.
 */
export function Donut({ parts, label, children }: DonutProps): ReactElement {
  return (
    <figure aria-label={label} className="relative grid size-32 shrink-0 place-items-center">
      <svg aria-hidden className="absolute inset-0 size-full -rotate-90" viewBox="0 0 36 36">
        <circle className="fill-none stroke-line" cx="18" cy="18" r={RADIUS} strokeWidth="3.2" />
        {slices(parts).map(({ key, tone, start, length, rest }) => (
          <circle
            className={`fill-none ${TONES[tone]}`}
            cx="18"
            cy="18"
            key={key}
            pathLength="100"
            r={RADIUS}
            strokeDasharray={`${String(length)} ${String(rest)}`}
            strokeDashoffset={-start}
            strokeWidth="3.2"
          />
        ))}
      </svg>
      <span className="relative flex flex-col items-center">{children}</span>
    </figure>
  );
}
