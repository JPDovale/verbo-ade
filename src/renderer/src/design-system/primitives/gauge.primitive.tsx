import type { ReactElement } from 'react';
import { Proportion } from './proportion.primitive';

export interface GaugeProps {
  readonly value: number;
  /** O valor da barra cheia (o maior da lista). */
  readonly max: number;
  /** O valor já escrito, ao lado da barra. */
  readonly children: string;
}

/**
 * Uma medida no fim de uma linha de lista: a barra curta, perto da maior, e o valor numa coluna de
 * largura fixa, encostado à direita, para as barras e os números se alinharem entre as linhas.
 */
export function Gauge({ value, max, children }: GaugeProps): ReactElement {
  return (
    <span className="flex shrink-0 items-center gap-2">
      <Proportion label={children} max={max} parts={[{ value, tone: 'idle' }]} size="mini" />
      <span className="w-20 text-right text-xs text-muted tabular-nums">{children}</span>
    </span>
  );
}
