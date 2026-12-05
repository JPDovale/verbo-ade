import type { ReactElement } from 'react';
import type { MetricsSummary } from '../../../../../shared/schemas/metrics.schema';
import { Chart } from '../../../design-system/patterns/chart.pattern';
import { Fact } from '../../../design-system/patterns/fact.pattern';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { Lines } from '../../../design-system/primitives/lines.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useFormats } from '../../language/hooks/use-formats.hook';
import { useWording } from '../hooks/use-wording.hook';

/**
 * Os PRs que os agentes abriram contra os que foram mergeados e os que foram fechados sem merge, por
 * semana, em três linhas (sem nenhum PR nas semanas, nada).
 */
export function MetricsPullsComponent({
  weeks,
}: {
  readonly weeks: MetricsSummary['weeks'];
}): ReactElement | null {
  const { metrics } = useWording();
  const formats = useFormats();
  if (weeks.top === 0) return null;
  const { points } = weeks;
  return (
    <Chart
      legend={[
        { label: metrics.openedPulls, tone: 'info' },
        { label: metrics.mergedPulls, tone: 'positive' },
        { label: metrics.closedPulls, tone: 'idle' },
      ]}
      title={metrics.pullsPerWeek}
    >
      <Lines
        label={metrics.pullsPerWeek}
        points={points.map(({ at, opened, merged, closed }) => ({
          key: String(at),
          label: `${metrics.weekOf(formats.day(at))}: ${metrics.openedPulls} ${formats.number(opened)}, ${metrics.mergedPulls} ${formats.number(merged)}, ${metrics.closedPulls} ${formats.number(closed)}`,
          tip: (
            <>
              <Text size="small">{metrics.weekOf(formats.day(at))}</Text>
              <Fact
                label={metrics.openedPulls}
                leading={<Dot label={metrics.openedPulls} tone="info" />}
              >
                {formats.number(opened)}
              </Fact>
              <Fact
                label={metrics.mergedPulls}
                leading={<Dot label={metrics.mergedPulls} tone="positive" />}
              >
                {formats.number(merged)}
              </Fact>
              <Fact
                label={metrics.closedPulls}
                leading={<Dot label={metrics.closedPulls} tone="idle" />}
              >
                {formats.number(closed)}
              </Fact>
            </>
          ),
        }))}
        series={[
          { key: 'opened', tone: 'info', values: points.map(({ opened }) => opened) },
          { key: 'merged', tone: 'positive', values: points.map(({ merged }) => merged) },
          { key: 'closed', tone: 'idle', values: points.map(({ closed }) => closed) },
        ]}
        top={formats.number(weeks.top)}
      />
    </Chart>
  );
}
