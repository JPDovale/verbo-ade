import type { ComponentProps, ReactElement, ReactNode } from 'react';
import { Dot } from '../primitives/dot.primitive';
import { Stack } from '../primitives/stack.primitive';
import { Text } from '../primitives/text.primitive';

/** Uma série na legenda: o nome e a cor do ponto. */
export interface ChartSeries {
  readonly label: string;
  readonly tone: ComponentProps<typeof Dot>['tone'];
}

export interface ChartProps {
  /** O título pequeno em cima. */
  readonly title: string;
  /** As séries do gráfico, num ponto de cor com o nome cada (sem legenda, nenhuma). */
  readonly legend?: readonly ChartSeries[];
  /** O gráfico. */
  readonly children: ReactNode;
}

/** Uma seção de gráfico: o título pequeno em cima, a legenda e, com folga, o gráfico embaixo. */
export function Chart({ title, legend = [], children }: ChartProps): ReactElement {
  return (
    <Stack align="stretch" gap="medium">
      <Text size="small" tone="muted">
        {title}
      </Text>
      {legend.length > 0 && (
        <Stack align="center" direction="row" gap="medium">
          {legend.map(({ label, tone }) => (
            <Stack align="center" direction="row" gap="tiny" key={label}>
              <Dot label={label} tone={tone} />
              <Text inline size="small" tone="muted">
                {label}
              </Text>
            </Stack>
          ))}
        </Stack>
      )}
      {children}
    </Stack>
  );
}
