import type { ReactElement, ReactNode } from 'react';

/**
 * Onde cada desenho fica no quadradinho, pela quantidade: um no centro; dois na diagonal; três em
 * triângulo; quatro nos cantos.
 */
const SLOTS = [
  [],
  ['inset-0 m-auto'],
  ['left-0 top-0', 'right-0 bottom-0'],
  ['left-1/2 top-0 -translate-x-1/2', 'left-0 bottom-0', 'right-0 bottom-0'],
  ['left-0 top-0', 'right-0 top-0', 'left-0 bottom-0', 'right-0 bottom-0'],
] as const;

export interface ClusterProps {
  /** Os desenhos (até quatro; o resto vira o número do último canto). */
  readonly items: readonly ReactNode[];
  /** Quantos ficaram de fora: o último canto mostra "+N" no lugar do quarto desenho. */
  readonly more?: number;
}

/**
 * Desenhos agrupados num quadradinho, sobrepostos sem se espalharem para os lados (os mascotes dos
 * agentes de uma sala): um, dois, três em triângulo, quatro nos cantos, ou três e o número dos outros.
 */
export function Cluster({ items, more = 0 }: ClusterProps): ReactElement {
  const shown = more > 0 ? items.slice(0, 3) : items.slice(0, 4);
  const slots = SLOTS[Math.min(shown.length + (more > 0 ? 1 : 0), 4)] ?? [];
  return (
    <span className="relative size-9 shrink-0">
      {shown.map((item, index) => (
        <span className={`absolute flex ${slots[index] ?? ''}`} key={index}>
          {item}
        </span>
      ))}
      {more > 0 && (
        <span
          className={`absolute flex size-5 items-center justify-center rounded-full bg-line text-xs font-medium text-muted ${slots[3] ?? ''}`}
        >
          {`+${more}`}
        </span>
      )}
    </span>
  );
}
