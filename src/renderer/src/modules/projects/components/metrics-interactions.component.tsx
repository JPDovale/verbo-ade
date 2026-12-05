import type { ReactElement } from 'react';
import type { MetricsSummary } from '../../../../../shared/schemas/metrics.schema';
import { Chart } from '../../../design-system/patterns/chart.pattern';
import { Fact } from '../../../design-system/patterns/fact.pattern';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { Lines } from '../../../design-system/primitives/lines.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useFormats } from '../../language/hooks/use-formats.hook';
import { useVerdicts } from '../hooks/use-verdicts.hook';
import { useWording } from '../hooks/use-wording.hook';

type Measured = MetricsSummary['interactions']['pulls'][number];

/** O detalhe de um PR ao passar o mouse: o número, quem o começou, as interações e o desfecho. */
function Tip({ pull, who }: { readonly pull: Measured; readonly who: string }): ReactElement {
  const { metrics } = useWording();
  const verdicts = useVerdicts();
  const formats = useFormats();
  return (
    <>
      <Text size="small">{`#${String(pull.number)} · ${who}`}</Text>
      <Fact label={metrics.messages} leading={<Dot label={metrics.messages} tone="info" />}>
        {formats.number(pull.messages)}
      </Fact>
      <Fact label={metrics.answers} leading={<Dot label={metrics.answers} tone="amber" />}>
        {formats.number(pull.answers)}
      </Fact>
      <Text size="small" tone="faint">
        {verdicts.label(pull.verdict)}
      </Text>
    </>
  );
}

/**
 * Quantas vezes a pessoa precisou intervir até cada PR aberto por um agente nos fluxos (as mensagens
 * e as respostas a pedidos de aprovação), um PR por ponto. Sem PR aberto por agente, nada.
 */
export function MetricsInteractionsComponent({
  interactions,
  names,
}: {
  readonly interactions: MetricsSummary['interactions'];
  /** Quem começou a tarefa do PR, pelo nome (sem agente, o começo do id da tarefa). */
  readonly names: (agent: string | null, task: string) => string;
}): ReactElement | null {
  const { metrics } = useWording();
  const formats = useFormats();
  const { opened, pulls, top } = interactions;
  if (opened === 0) return null;
  return (
    <Chart
      legend={
        pulls.length === 0
          ? []
          : [
              { label: metrics.messages, tone: 'info' },
              { label: metrics.answers, tone: 'amber' },
            ]
      }
      title={metrics.interactionsPerPull}
    >
      {pulls.length === 0 ? (
        <Text size="small" tone="faint">
          {metrics.noInteractions}
        </Text>
      ) : (
        <Lines
          label={metrics.interactionsPerPull}
          points={pulls.map((pull) => ({
            key: pull.url,
            label: `#${String(pull.number)}: ${formats.number(pull.messages + pull.answers)}`,
            tip: <Tip pull={pull} who={names(pull.agent, pull.taskId)} />,
          }))}
          series={[
            { key: 'messages', tone: 'info', values: pulls.map((one) => one.messages) },
            { key: 'answers', tone: 'amber', values: pulls.map((one) => one.answers) },
          ]}
          top={formats.number(top)}
        />
      )}
    </Chart>
  );
}
