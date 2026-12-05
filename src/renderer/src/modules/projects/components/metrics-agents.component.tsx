import type { ReactElement } from 'react';
import type { MetricsSummary } from '../../../../../shared/schemas/metrics.schema';
import { Chart } from '../../../design-system/patterns/chart.pattern';
import { Fact } from '../../../design-system/patterns/fact.pattern';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { Ranking } from '../../../design-system/primitives/ranking.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useFormats } from '../../language/hooks/use-formats.hook';
import { useWording } from '../hooks/use-wording.hook';

type Usage = MetricsSummary['agents'][number];

/** O detalhe de um agente ao passar o mouse: chamadas, falhas, turnos medidos e tokens. */
function Details({ usage, name }: { readonly usage: Usage; readonly name: string }): ReactElement {
  const { metrics } = useWording();
  const formats = useFormats();
  const metered = usage.measured > 0;
  const shown = (value: number): string => (metered ? formats.number(value) : '–');
  return (
    <>
      <Text size="small">{name}</Text>
      <Text size="small" tone="faint">
        {usage.runtime}
      </Text>
      <Text size="small" tone="muted">
        {`${metrics.calls(usage.calls, formats.number(usage.calls))} · ${metrics.failures(usage.failed, formats.number(usage.failed))}`}
      </Text>
      <Fact label={metrics.input} leading={<Dot label={metrics.input} tone="info" />}>
        {shown(usage.input)}
      </Fact>
      <Fact label={metrics.output} leading={<Dot label={metrics.output} tone="amber" />}>
        {shown(usage.output)}
      </Fact>
      <Fact label={metrics.cacheRead}>{shown(usage.cacheRead)}</Fact>
      <Fact label={metrics.cacheWrite}>{shown(usage.cacheWrite)}</Fact>
      <Text size="small" tone="faint">
        {metrics.measured(formats.number(usage.measured), formats.number(usage.turns))}
      </Text>
    </>
  );
}

/** Os tokens de cada agente e modelo, em barras na mesma escala (entrada e saída), com as chamadas. */
export function MetricsAgentsComponent({
  agents,
  names,
}: {
  readonly agents: MetricsSummary['agents'];
  /** O nome de um agente pelo slug. */
  readonly names: (slug: string) => string;
}): ReactElement {
  const { metrics } = useWording();
  const formats = useFormats();
  return (
    <Chart
      legend={[
        { label: metrics.input, tone: 'info' },
        { label: metrics.output, tone: 'amber' },
      ]}
      title={metrics.byAgent}
    >
      <Ranking
        label={metrics.byAgent}
        rows={agents.map((usage) => {
          const name = names(usage.agent);
          const metered = usage.measured > 0;
          const total = formats.compact(usage.input + usage.output);
          return {
            key: usage.id,
            name: usage.repeated ? `${name} · ${usage.runtime}` : name,
            value: metered ? total : '–',
            label: `${name}: ${metrics.tokens(total)}`,
            parts: metered
              ? [
                  { value: usage.input, tone: 'info' },
                  { value: usage.output, tone: 'amber' },
                ]
              : [],
            tip: <Details name={name} usage={usage} />,
          };
        })}
      />
    </Chart>
  );
}
