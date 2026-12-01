import { useMemo, useState, type ReactElement, type ReactNode } from 'react';
import type { MetricsReport, PullVerdict } from '../../../../../shared/schemas/metrics.schema';
import { Fact } from '../../../design-system/patterns/fact.pattern';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Columns, type Column } from '../../../design-system/primitives/columns.primitive';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { Grid } from '../../../design-system/primitives/grid.primitive';
import { HoverCard } from '../../../design-system/primitives/hover-card.primitive';
import { Proportion } from '../../../design-system/primitives/proportion.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useFormats } from '../hooks/use-formats.hook';
import { useMetrics } from '../hooks/use-metrics.hook';
import { useVerdicts } from '../hooks/use-verdicts.hook';
import { useWording } from '../hooks/use-wording.hook';
import { TaskComponent } from './task.component';

type Task = MetricsReport['tasks'][number];
const PAGE = 15;
/** Quantos dias o gráfico por dia mostra, e quantas tarefas (ou PRs) os outros. */
const DAYS = 14;
const RECENT = 20;
const HALF_DAY = 43_200_000;
/** O dia de um instante no fuso da máquina, como chave (`2026-11-29`). */
const DAY_KEY = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** O agente que começou a tarefa (sem chamada, o começo do id). */
function agentOf(task: Task): string {
  return task.executions[0]?.calls[0]?.agent ?? task.taskId.slice(0, 8);
}

/** O tempo de tarefa é o que o agente trabalhou nela (sem a espera pela pessoa entre execuções). */
function medianOf(tasks: readonly Task[]): number | undefined {
  const sorted = tasks.flatMap((task) => task.elapsedMs ?? []).toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const center = sorted[middle];
  if (center === undefined || sorted.length % 2 === 1) return center;
  return (center + (sorted[middle - 1] ?? center)) / 2;
}

/** Os últimos dias até o da tarefa mais nova, do mais velho ao mais novo (meio em meio dia: o horário de verão não pula nenhum). */
function lastDays(last: number): { readonly key: string; readonly at: number }[] {
  const days: { key: string; at: number }[] = [];
  for (let at = last; days.length < DAYS; at -= HALF_DAY) {
    const key = DAY_KEY.format(at);
    if (!days.some((day) => day.key === key)) days.unshift({ key, at });
  }
  return days;
}

/** Quantas tarefas há de cada desfecho, na ordem da legenda (só os que aparecem). */
function countsOf(
  runs: readonly Task[],
  order: readonly PullVerdict[],
): { readonly verdict: PullVerdict; readonly count: number }[] {
  return order.flatMap((verdict) => {
    const count = runs.filter((run) => run.verdict === verdict).length;
    return count === 0 ? [] : [{ verdict, count }];
  });
}

/** Um indicador: o nome, o número em destaque e, embaixo, o que o explica. */
function Tile({
  label,
  value,
  children,
}: {
  readonly label: string;
  readonly value: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <Card>
      <Row>
        <Stack align="stretch" fill gap="hair">
          <Text size="small" tone="muted">
            {label}
          </Text>
          <Text size="figure">{value}</Text>
          {children}
        </Stack>
      </Row>
    </Card>
  );
}

function Overview({ report }: { readonly report: MetricsReport }): ReactElement {
  const { metrics } = useWording();
  const formats = useFormats();
  const { summary, tasks } = report;
  const fixed = summary.fixed ?? 0;
  const reverted = summary.reverted ?? 0;
  const accepted = summary.accepted ?? 0;
  const settled = accepted + fixed + reverted;
  const median = medianOf(tasks);
  const longest = Math.max(0, ...tasks.map((task) => task.elapsedMs ?? 0));
  const acceptance = settled === 0 ? '–' : formats.percent(accepted / settled);
  return (
    <Grid>
      <Tile label={metrics.tasks} value={formats.number(tasks.length)}>
        <Text size="small" tone="faint">
          {metrics.withPull(formats.number(tasks.length - (summary['no-pr'] ?? 0)))}
        </Text>
      </Tile>
      <Tile label={metrics.acceptance} value={acceptance}>
        <Proportion
          label={`${metrics.acceptance} ${acceptance}`}
          parts={[
            { value: accepted, tone: 'positive' },
            { value: fixed, tone: 'accent' },
            { value: reverted, tone: 'danger' },
          ]}
        />
        <Text size="small" tone="faint">
          {metrics.evaluated(formats.number(settled))}
        </Text>
      </Tile>
      <Tile label={metrics.rework} value={formats.number(fixed + reverted)}>
        <Text size="small" tone="faint">
          {metrics.reworkDetail(formats.number(fixed), formats.number(reverted))}
        </Text>
      </Tile>
      <Tile label={metrics.median} value={formats.duration(median)}>
        <Text size="small" tone="faint">
          {metrics.longest(formats.duration(longest))}
        </Text>
      </Tile>
    </Grid>
  );
}

/** A barra dos desfechos de todas as tarefas, com a legenda que vale para os gráficos de baixo. */
function Outcomes({ tasks }: { readonly tasks: readonly Task[] }): ReactElement {
  const { metrics } = useWording();
  const verdicts = useVerdicts();
  const formats = useFormats();
  const counts = countsOf(tasks, verdicts.order);
  const label = counts
    .map(({ verdict, count }) => `${verdicts.label(verdict)} ${formats.number(count)}`)
    .join(', ');
  return (
    <Field title={metrics.outcomes}>
      <Proportion
        label={label}
        parts={counts.map(({ verdict, count }) => ({ value: count, tone: verdicts.tone(verdict) }))}
        size="bar"
      />
      <Stack align="center" direction="row" gap="medium" wrap>
        {counts.map(({ verdict, count }) => (
          <Stack align="center" direction="row" gap="tiny" key={verdict}>
            <Dot label={verdicts.label(verdict)} tone={verdicts.tone(verdict)} />
            <Text inline size="small" tone="muted">
              {verdicts.label(verdict)}
            </Text>
            <Text inline size="small">
              {formats.number(count)}
            </Text>
          </Stack>
        ))}
      </Stack>
    </Field>
  );
}

/** O que aparece ao passar o mouse numa coluna: o título e quantas de cada desfecho. */
function Tip({
  title,
  runs,
  children,
}: {
  readonly title: string;
  readonly runs: readonly Task[];
  readonly children?: ReactNode;
}): ReactElement {
  const verdicts = useVerdicts();
  const formats = useFormats();
  return (
    <>
      <Text size="small">{title}</Text>
      {children}
      {countsOf(runs, verdicts.order).map(({ verdict, count }) => (
        <Fact
          key={verdict}
          label={verdicts.label(verdict)}
          leading={<Dot label={verdicts.label(verdict)} tone={verdicts.tone(verdict)} />}
        >
          {formats.number(count)}
        </Fact>
      ))}
    </>
  );
}

/** Quantas tarefas começaram em cada um dos últimos dias, cada coluna dividida pelos desfechos. */
function PerDay({ tasks }: { readonly tasks: readonly Task[] }): ReactElement {
  const { metrics } = useWording();
  const verdicts = useVerdicts();
  const formats = useFormats();
  const last = Math.max(...tasks.map((task) => Date.parse(task.startedAt)));
  const days = lastDays(last);
  const columns: Column[] = days.map(({ key, at }) => {
    const runs = tasks.filter((task) => DAY_KEY.format(Date.parse(task.startedAt)) === key);
    const total = metrics.taskCount(runs.length, formats.number(runs.length));
    return {
      key,
      label: `${formats.day(at)}: ${total}`,
      parts: countsOf(runs, verdicts.order).map(({ verdict, count }) => ({
        value: count,
        tone: verdicts.tone(verdict),
      })),
      tip: (
        <Tip runs={runs} title={formats.day(at)}>
          <Text size="small" tone="faint">
            {total}
          </Text>
        </Tip>
      ),
    };
  });
  const busiest = Math.max(
    ...columns.map((column) => column.parts.reduce((t, p) => t + p.value, 0)),
  );
  const [first, final] = [days[0], days.at(-1)];
  return (
    <Field title={metrics.perDay(formats.number(DAYS))}>
      <Columns
        columns={columns}
        end={final && formats.day(final.at)}
        label={metrics.perDay(formats.number(DAYS))}
        start={first && formats.day(first.at)}
        top={formats.number(busiest)}
      />
    </Field>
  );
}

/** Quanto cada uma das últimas tarefas levou, da mais velha à mais nova, na cor do desfecho. */
function Durations({ tasks }: { readonly tasks: readonly Task[] }): ReactElement | null {
  const { metrics } = useWording();
  const verdicts = useVerdicts();
  const formats = useFormats();
  const recent = tasks
    .filter((run) => run.elapsedMs !== null)
    .toSorted((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))
    .slice(-RECENT);
  if (recent.length < 2) return null;
  const longest = Math.max(...recent.map((run) => run.elapsedMs ?? 0));
  const title = metrics.durations(formats.number(recent.length));
  const [first, final] = [recent[0], recent.at(-1)];
  return (
    <Field title={title}>
      <Columns
        columns={recent.map((run) => {
          const agent = agentOf(run);
          const took = formats.duration(run.elapsedMs);
          return {
            key: run.taskId,
            label: `${agent} · ${took}`,
            parts: [{ value: run.elapsedMs ?? 0, tone: verdicts.tone(run.verdict) }],
            tip: (
              <Tip runs={[run]} title={`${agent} · ${formats.date(Date.parse(run.startedAt))}`}>
                <Text size="small" tone="faint">
                  {took}
                </Text>
              </Tip>
            ),
          };
        })}
        end={final && formats.day(Date.parse(final.startedAt))}
        label={title}
        start={first && formats.day(Date.parse(first.startedAt))}
        top={formats.duration(longest)}
      />
    </Field>
  );
}

/** A legenda de um gráfico: um ponto de cor e o nome de cada série. */
function Legend({
  items,
}: {
  readonly items: readonly { readonly label: string; readonly tone: 'info' | 'amber' }[];
}): ReactElement {
  return (
    <Stack align="center" direction="row" gap="medium">
      {items.map(({ label, tone }) => (
        <Stack align="center" direction="row" gap="tiny" key={label}>
          <Dot label={label} tone={tone} />
          <Text inline size="small" tone="muted">
            {label}
          </Text>
        </Stack>
      ))}
    </Stack>
  );
}

type Measured = {
  readonly task: Task;
  readonly pull: Task['pullRequests'][number];
  readonly messages: number;
  readonly answers: number;
};

/** Os PRs que os agentes abriram, do mais velho ao mais novo, e quantos deles têm a medição. */
function measuredOf(tasks: readonly Task[]): {
  readonly measured: Measured[];
  readonly opened: number;
} {
  const opened = tasks
    .toSorted((a, b) => a.startedAt.localeCompare(b.startedAt))
    .flatMap((task) =>
      task.pullRequests.filter((pull) => pull.openedByAgent).map((pull) => ({ task, pull })),
    );
  return {
    opened: opened.length,
    measured: opened.flatMap(({ task, pull }) => {
      const counted = pull.humanInteractionsBeforeOpen;
      return counted === undefined ? [] : [{ task, pull, ...counted }];
    }),
  };
}

/**
 * Quantas vezes a pessoa precisou intervir até cada PR aberto por um agente (as mensagens e as
 * respostas a pedidos de aprovação), um PR por coluna, com a média e quantos saíram sem nenhuma.
 */
function Interactions({ tasks }: { readonly tasks: readonly Task[] }): ReactElement | null {
  const { metrics } = useWording();
  const verdicts = useVerdicts();
  const formats = useFormats();
  const { measured, opened } = measuredOf(tasks);
  if (opened === 0) return null;
  const recent = measured.slice(-RECENT);
  const totals = measured.map(({ messages, answers }) => messages + answers);
  const average = totals.reduce((sum, one) => sum + one, 0) / Math.max(1, totals.length);
  const none = totals.filter((total) => total === 0).length;
  const left = opened - measured.length;
  const summary = [
    metrics.interactionsSummary(formats.decimal(average), formats.number(none)),
    left === 0 ? '' : metrics.unmeasuredPulls(left, formats.number(left)),
  ].filter(Boolean);
  const [first, final] = [recent[0], recent.at(-1)];
  return (
    <Field title={metrics.interactionsPerPull}>
      {recent.length === 0 ? (
        <Text size="small" tone="faint">
          {metrics.noInteractions}
        </Text>
      ) : (
        <>
          <Legend
            items={[
              { label: metrics.messages, tone: 'info' },
              { label: metrics.answers, tone: 'amber' },
            ]}
          />
          <Columns
            columns={recent.map(({ task, pull, messages, answers }) => {
              const number = pull.url.split('/').at(-1) ?? '';
              return {
                key: pull.url,
                label: `#${number}: ${formats.number(messages + answers)}`,
                parts: [
                  { value: messages, tone: 'info' },
                  { value: answers, tone: 'amber' },
                ],
                tip: (
                  <>
                    <Text size="small">{`#${number} · ${agentOf(task)}`}</Text>
                    <Fact
                      label={metrics.messages}
                      leading={<Dot label={metrics.messages} tone="info" />}
                    >
                      {formats.number(messages)}
                    </Fact>
                    <Fact
                      label={metrics.answers}
                      leading={<Dot label={metrics.answers} tone="amber" />}
                    >
                      {formats.number(answers)}
                    </Fact>
                    <Text size="small" tone="faint">
                      {verdicts.label(pull.verdict)}
                    </Text>
                  </>
                ),
              };
            })}
            end={final && formats.day(Date.parse(final.task.startedAt))}
            label={metrics.interactionsPerPull}
            start={first && formats.day(Date.parse(first.task.startedAt))}
            top={formats.number(
              Math.max(...recent.map(({ messages, answers }) => messages + answers)),
            )}
          />
        </>
      )}
      <Text size="small" tone="faint">
        {summary.join(' · ')}
      </Text>
    </Field>
  );
}

interface AgentUsage {
  readonly id: string;
  readonly agent: string;
  readonly runtime: string;
  calls: number;
  failed: number;
  turns: number;
  measured: number;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

/** Soma uma chamada nos números do agente (sem telemetria, os tokens ficam como estão). */
function add(row: AgentUsage, call: Task['executions'][number]['calls'][number]): void {
  row.calls += 1;
  row.failed += Number(call.status === 'failed');
  row.turns += call.turns;
  row.measured += call.measuredTurns;
  const { tokens } = call;
  if (tokens === null) return;
  row.input += tokens.input.total;
  row.output += tokens.output;
  row.cacheRead += tokens.input.cacheRead;
  row.cacheWrite += tokens.input.cacheWrite ?? 0;
}

function usageOf(tasks: readonly Task[]): AgentUsage[] {
  const groups = new Map<string, AgentUsage>();
  for (const execution of tasks.flatMap((task) => task.executions)) {
    for (const call of execution.calls) {
      const runtime = [call.provider, call.model, call.effort].filter(Boolean).join(' · ');
      const id = JSON.stringify([call.agent, call.provider, call.model, call.effort]);
      const row = groups.get(id) ?? {
        id,
        agent: call.agent,
        runtime,
        calls: 0,
        failed: 0,
        turns: 0,
        measured: 0,
        input: 0,
        output: 0,
        cacheRead: 0,
        cacheWrite: 0,
      };
      add(row, call);
      groups.set(id, row);
    }
  }
  return [...groups.values()].toSorted(
    (a, b) => b.calls - a.calls || a.agent.localeCompare(b.agent),
  );
}

/** O detalhe de um agente ao passar o mouse: chamadas, falhas, turnos medidos e tokens. */
function AgentDetails({ usage }: { readonly usage: AgentUsage }): ReactElement {
  const { metrics } = useWording();
  const formats = useFormats();
  const metered = usage.measured > 0;
  return (
    <>
      <Text size="small">{usage.agent}</Text>
      <Text size="small" tone="faint">
        {usage.runtime}
      </Text>
      <Text size="small" tone="muted">
        {`${metrics.calls(usage.calls, formats.number(usage.calls))} · ${metrics.failures(usage.failed, formats.number(usage.failed))}`}
      </Text>
      <Fact label={metrics.input} leading={<Dot label={metrics.input} tone="info" />}>
        {metered ? formats.number(usage.input) : '–'}
      </Fact>
      <Fact label={metrics.output} leading={<Dot label={metrics.output} tone="amber" />}>
        {metered ? formats.number(usage.output) : '–'}
      </Fact>
      <Fact label={metrics.cacheRead}>{metered ? formats.number(usage.cacheRead) : '–'}</Fact>
      <Fact label={metrics.cacheWrite}>{metered ? formats.number(usage.cacheWrite) : '–'}</Fact>
      <Text size="small" tone="faint">
        {metrics.measured(formats.number(usage.measured), formats.number(usage.turns))}
      </Text>
    </>
  );
}

/** Os tokens de cada agente e modelo, em barras na mesma escala (entrada e saída), com as chamadas. */
function Agents({ tasks }: { readonly tasks: readonly Task[] }): ReactElement {
  const { metrics } = useWording();
  const formats = useFormats();
  const agents = useMemo(() => usageOf(tasks), [tasks]);
  const most = Math.max(1, ...agents.map((usage) => usage.input + usage.output));
  return (
    <Field title={metrics.byAgent}>
      <Legend
        items={[
          { label: metrics.input, tone: 'info' },
          { label: metrics.output, tone: 'amber' },
        ]}
      />
      <Card>
        {agents.map((usage) => {
          const metered = usage.measured > 0;
          const total = formats.compact(usage.input + usage.output);
          return (
            <Row key={usage.id}>
              <HoverCard content={<AgentDetails usage={usage} />} layout="row">
                <Stack align="stretch" fill gap="tiny">
                  <Stack align="center" direction="row" gap="small">
                    <Text inline>{usage.agent}</Text>
                    <Text inline size="small" tone="faint">
                      {usage.runtime}
                    </Text>
                    <Spacer />
                    <Text inline size="small" tone="muted">
                      {metered ? metrics.tokens(total) : '–'}
                    </Text>
                  </Stack>
                  <Proportion
                    label={metrics.tokens(total)}
                    max={most}
                    parts={
                      metered
                        ? [
                            { value: usage.input, tone: 'info' },
                            { value: usage.output, tone: 'amber' },
                          ]
                        : []
                    }
                  />
                  <Text size="small" tone="faint">
                    {`${metrics.calls(usage.calls, formats.number(usage.calls))} · ${metrics.failures(usage.failed, formats.number(usage.failed))}`}
                  </Text>
                </Stack>
              </HoverCard>
            </Row>
          );
        })}
      </Card>
    </Field>
  );
}

function History({ tasks }: { readonly tasks: readonly Task[] }): ReactElement {
  const { metrics } = useWording();
  const [limit, setLimit] = useState(PAGE);
  const longest = Math.max(1, ...tasks.map((task) => task.elapsedMs ?? 0));
  return (
    <Field title={metrics.history}>
      {tasks.slice(0, limit).map((task) => (
        <TaskComponent key={task.taskId} longest={longest} task={task} />
      ))}
      {limit < tasks.length && (
        <Stack align="start">
          <Button onPress={() => setLimit((before) => before + PAGE)} variant="quiet">
            {metrics.more}
          </Button>
        </Stack>
      )}
    </Field>
  );
}

function MetricsBody({ report }: { readonly report: MetricsReport }): ReactElement {
  const { metrics } = useWording();
  const { tasks } = report;
  if (tasks.length === 0) return <Text tone="faint">{metrics.empty}</Text>;
  return (
    <>
      <Overview report={report} />
      <Outcomes tasks={tasks} />
      <PerDay tasks={tasks} />
      <Durations tasks={tasks} />
      <Interactions tasks={tasks} />
      <Agents tasks={tasks} />
      <History tasks={tasks} />
    </>
  );
}

/**
 * As métricas de um projeto, por tarefa: os indicadores em destaque, os desfechos, as tarefas por dia
 * e a duração das últimas, as interações humanas por PR, os tokens por agente e o histórico, cada
 * gráfico com os números ao passar o mouse. Com a janela aberta, se atualizam sozinhas.
 */
export function MetricsComponent({ project }: { readonly project: string }): ReactElement {
  const { loading } = useWording();
  const state = useMetrics(project);
  return (
    <Stack align="stretch" gap="large">
      {state.status === 'loading' && <Text tone="faint">{loading}</Text>}
      {state.status === 'failed' && <Text tone="danger">{state.error.message}</Text>}
      {state.status === 'ready' && <MetricsBody report={state.report} />}
    </Stack>
  );
}
