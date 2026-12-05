import { useMemo, useState, type ReactElement } from 'react';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { MetricsSummary } from '../../../../../shared/schemas/metrics.schema';
import { Fact } from '../../../design-system/patterns/fact.pattern';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Donut } from '../../../design-system/primitives/donut.primitive';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useFormats } from '../../language/hooks/use-formats.hook';
import { useMetrics } from '../hooks/use-metrics.hook';
import { useVerdicts } from '../hooks/use-verdicts.hook';
import { useWording } from '../hooks/use-wording.hook';
import { MetricsActivityComponent } from './metrics-activity.component';
import { MetricsAgentsComponent } from './metrics-agents.component';
import { MetricsHistoryComponent } from './metrics-history.component';
import { MetricsInteractionsComponent } from './metrics-interactions.component';
import { MetricsPullsComponent } from './metrics-pulls.component';

/** Quantas tarefas o histórico mostra de cada vez. */
const PAGE = 15;

/** Um número em destaque com o nome embaixo. */
function Figure({
  label,
  value,
}: {
  readonly label: string;
  readonly value: string;
}): ReactElement {
  return (
    <Stack align="start" gap="none">
      <Text size="figure">{value}</Text>
      <Text size="small" tone="muted">
        {label}
      </Text>
    </Stack>
  );
}

/**
 * O resumo: a rosca dos desfechos com o total de tarefas no meio, a legenda com quantas de cada, e a
 * aceitação (das que já têm desfecho verificado) e a duração mediana.
 */
function Overview({ overview }: { readonly overview: MetricsSummary['overview'] }): ReactElement {
  const { metrics } = useWording();
  const verdicts = useVerdicts();
  const formats = useFormats();
  const { verdicts: counts, total, acceptance, medianMs } = overview;
  const label = counts
    .map(({ verdict, count }) => `${verdicts.label(verdict)} ${formats.number(count)}`)
    .join(', ');
  return (
    <Card>
      <Row>
        <Stack align="center" direction="row" fill gap="large" wrap>
          <Donut
            label={label}
            parts={counts.map(({ verdict, count }) => ({
              value: count,
              tone: verdicts.tone(verdict),
            }))}
          >
            <Text size="figure">{formats.number(total)}</Text>
            <Text size="small" tone="muted">
              {metrics.tasks}
            </Text>
          </Donut>
          <Stack align="stretch" gap="tiny">
            {counts.map(({ verdict, count }) => (
              <Fact
                key={verdict}
                label={verdicts.label(verdict)}
                leading={<Dot label={verdicts.label(verdict)} tone={verdicts.tone(verdict)} />}
              >
                {formats.number(count)}
              </Fact>
            ))}
          </Stack>
          <Spacer />
          <Stack align="start" gap="medium">
            <Figure
              label={metrics.acceptance}
              value={acceptance === null ? '–' : formats.percent(acceptance)}
            />
            <Figure label={metrics.median} value={formats.duration(medianMs)} />
          </Stack>
        </Stack>
      </Row>
    </Card>
  );
}

function MetricsBody({
  summary,
  agents,
  onMore,
}: {
  readonly summary: MetricsSummary;
  readonly agents: readonly Agent[];
  readonly onMore: () => void;
}): ReactElement {
  const { metrics } = useWording();
  const names = useMemo(() => {
    const known = new Map(agents.map((agent) => [agent.slug, agent.name]));
    return (slug: string) => known.get(slug) ?? slug;
  }, [agents]);
  if (summary.overview.total === 0) return <Text tone="faint">{metrics.empty}</Text>;
  return (
    <>
      <Overview overview={summary.overview} />
      <MetricsActivityComponent days={summary.days} />
      <MetricsPullsComponent weeks={summary.weeks} />
      <MetricsInteractionsComponent
        interactions={summary.interactions}
        names={(agent, task) => (agent === null ? task.slice(0, 8) : names(agent))}
      />
      <MetricsAgentsComponent agents={summary.agents} names={names} />
      <MetricsHistoryComponent history={summary.history} onMore={onMore} />
    </>
  );
}

/**
 * As métricas de um projeto, já apuradas pelo servidor: a rosca dos desfechos com a aceitação e a
 * mediana, o calendário das tarefas por dia, os PRs abertos e mergeados por semana, as interações
 * humanas por PR, os tokens por agente (pelo nome) e o histórico, cada gráfico com os números ao
 * passar o mouse. Com a janela aberta, se atualizam sozinhas.
 */
export function MetricsComponent({
  project,
  agents = [],
}: {
  readonly project: string;
  /** Os agentes do projeto: os gráficos os mostram pelo nome. */
  readonly agents?: readonly Agent[] | undefined;
}): ReactElement {
  const { loading } = useWording();
  const [limit, setLimit] = useState(PAGE);
  const state = useMetrics(project, limit);
  return (
    <Stack align="stretch" gap="large">
      {state.status === 'loading' && <Text tone="faint">{loading}</Text>}
      {state.status === 'failed' && <Text tone="danger">{state.error.message}</Text>}
      {state.status === 'ready' && (
        <MetricsBody
          agents={agents}
          onMore={() => setLimit((before) => before + PAGE)}
          summary={state.summary}
        />
      )}
    </Stack>
  );
}
