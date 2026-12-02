import { useMemo, useState, type ReactElement, type ReactNode } from 'react';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { MetricsReport, PullVerdict } from '../../../../../shared/schemas/metrics.schema';
import { Fact } from '../../../design-system/patterns/fact.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import {
  Calendar,
  type CalendarDay,
  type CalendarLevel,
} from '../../../design-system/primitives/calendar.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Donut } from '../../../design-system/primitives/donut.primitive';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { Lines } from '../../../design-system/primitives/lines.primitive';
import { Ranking } from '../../../design-system/primitives/ranking.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useFormats } from '../hooks/use-formats.hook';
import { useMetrics } from '../hooks/use-metrics.hook';
import { useToday, type Today } from '../hooks/use-today.hook';
import { useVerdicts } from '../hooks/use-verdicts.hook';
import { useWording } from '../hooks/use-wording.hook';
import { TaskComponent } from './task.component';

type Task = MetricsReport['tasks'][number];
const PAGE = 15;
/** Quantas semanas o calendário mostra, e quantos PRs o gráfico de interações. */
const WEEKS = 53;
const RECENT = 20;
const HALF_DAY = 43_200_000;
/** Quantas semanas o gráfico dos PRs abertos e mergeados mostra. */
const PULL_WEEKS = 12;
const WEEK = 604_800_000;
/** O dia de um instante no fuso da máquina, como chave (`2026-11-29`). */
const DAY_KEY = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** O nome de um agente pelo slug (o codinome só identifica; sem o agente, fica o slug). */
type Names = (slug: string) => string;

/** O agente que começou a tarefa, pelo nome (sem chamada, o começo do id). */
function agentOf(task: Task, names: Names): string {
  const slug = task.executions[0]?.calls[0]?.agent;
  return slug === undefined ? task.taskId.slice(0, 8) : names(slug);
}

/** Uma seção da página: o título pequeno em cima e, com folga, o gráfico embaixo. */
function Section({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <Stack align="stretch" gap="medium">
      <Text size="small" tone="muted">
        {title}
      </Text>
      {children}
    </Stack>
  );
}

/** O tempo de tarefa é o que o agente trabalhou nela (sem a espera pela pessoa entre execuções). */
function medianOf(tasks: readonly Task[]): number | undefined {
  const sorted = tasks.flatMap((task) => task.elapsedMs ?? []).toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const center = sorted[middle];
  if (center === undefined || sorted.length % 2 === 1) return center;
  return (center + (sorted[middle - 1] ?? center)) / 2;
}

/**
 * Os dias do calendário, do mais velho ao mais novo: as últimas semanas inteiras até hoje, a primeira
 * começando no domingo (meio em meio dia: o horário de verão não pula nenhum).
 */
function calendarDays(today: Today): { readonly key: string; readonly at: number }[] {
  const count = (WEEKS - 1) * 7 + today.weekday + 1;
  const days: { key: string; at: number }[] = [];
  for (let at = today.at; days.length < count; at -= HALF_DAY) {
    const key = DAY_KEY.format(at);
    if (!days.some((day) => day.key === key)) days.unshift({ key, at });
  }
  return days;
}

/** O tom de um dia no calendário, pela fração do dia mais cheio (nada é 0; qualquer coisa, ao menos 1). */
const LIT: readonly CalendarLevel[] = [1, 2, 3, 4];

function levelOf(count: number, most: number): CalendarLevel {
  if (count === 0) return 0;
  const step = Math.ceil((count / Math.max(1, most)) * LIT.length) - 1;
  return LIT[Math.min(LIT.length - 1, Math.max(0, step))] ?? 4;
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
function Overview({ report }: { readonly report: MetricsReport }): ReactElement {
  const { metrics } = useWording();
  const verdicts = useVerdicts();
  const formats = useFormats();
  const { summary, tasks } = report;
  const accepted = summary.accepted ?? 0;
  const settled = accepted + (summary.fixed ?? 0) + (summary.reverted ?? 0);
  const counts = countsOf(tasks, verdicts.order);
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
            <Text size="figure">{formats.number(tasks.length)}</Text>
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
              value={settled === 0 ? '–' : formats.percent(accepted / settled)}
            />
            <Figure label={metrics.median} value={formats.duration(medianOf(tasks))} />
          </Stack>
        </Stack>
      </Row>
    </Card>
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

/** Quantas tarefas começaram em cada dia das últimas semanas, num calendário de atividade. */
function Activity({ tasks }: { readonly tasks: readonly Task[] }): ReactElement {
  const { metrics } = useWording();
  const formats = useFormats();
  const today = useToday();
  const byDay = Map.groupBy(tasks, (task) => DAY_KEY.format(Date.parse(task.startedAt)));
  const days = calendarDays(today);
  const most = Math.max(1, ...days.map(({ key }) => byDay.get(key)?.length ?? 0));
  const cells: CalendarDay[] = days.map(({ key, at }) => {
    const runs = byDay.get(key) ?? [];
    const total = metrics.taskCount(runs.length, formats.number(runs.length));
    return {
      key,
      level: levelOf(runs.length, most),
      label: `${formats.day(at)}: ${total}`,
      tip: (
        <Tip runs={runs} title={formats.day(at)}>
          <Text size="small" tone="faint">
            {total}
          </Text>
        </Tip>
      ),
    };
  });
  const [first, final] = [days[0], days.at(-1)];
  return (
    <Section title={metrics.perDay}>
      <Calendar
        days={cells}
        end={final && formats.month(final.at)}
        label={metrics.perDay}
        start={first && formats.month(first.at)}
      />
    </Section>
  );
}

/** A legenda de um gráfico: um ponto de cor e o nome de cada série. */
function Legend({
  items,
}: {
  readonly items: readonly {
    readonly label: string;
    readonly tone: 'info' | 'amber' | 'positive' | 'idle';
  }[];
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

interface PullWeek {
  readonly at: number;
  opened: number;
  merged: number;
  closed: number;
}

/**
 * As últimas semanas, da mais velha à desta: quantos PRs os agentes abriram (pelo começo da tarefa),
 * quantos foram mergeados (pelo evento do merge) e quantos foram fechados sem merge (pelo último
 * fechamento: um PR reaberto e fechado de novo conta uma vez, na semana em que fechou por último).
 */
function pullWeeks(tasks: readonly Task[], today: Today): PullWeek[] {
  const first = today.week - (PULL_WEEKS - 1) * WEEK;
  const weeks: PullWeek[] = Array.from({ length: PULL_WEEKS }, (_, index) => ({
    at: first + index * WEEK,
    opened: 0,
    merged: 0,
    closed: 0,
  }));
  const weekOf = (at: string): PullWeek | undefined =>
    weeks[Math.floor((Date.parse(at) - first) / WEEK)];
  for (const task of tasks) {
    for (const pull of task.pullRequests.filter((one) => one.openedByAgent)) {
      const opened = weekOf(task.startedAt);
      if (opened) opened.opened += 1;
      const merge = pull.events.find(({ kind }) => kind === 'merged');
      const merged = merge && weekOf(merge.at);
      if (merged) merged.merged += 1;
      // O GitHub fecha também o PR que mergeia: o fechamento só conta no PR sem merge.
      const close =
        pull.verdict === 'closed' && pull.events.findLast(({ kind }) => kind === 'closed');
      const closed = close && weekOf(close.at);
      if (closed) closed.closed += 1;
    }
  }
  return weeks;
}

/**
 * Os PRs que os agentes abriram contra os que foram mergeados e os que foram fechados sem merge, por
 * semana, em três linhas.
 */
function Pulls({ tasks }: { readonly tasks: readonly Task[] }): ReactElement | null {
  const { metrics } = useWording();
  const formats = useFormats();
  const today = useToday();
  const weeks = pullWeeks(tasks, today);
  const most = Math.max(...weeks.flatMap(({ opened, merged, closed }) => [opened, merged, closed]));
  if (most === 0) return null;
  return (
    <Section title={metrics.pullsPerWeek}>
      <Legend
        items={[
          { label: metrics.openedPulls, tone: 'info' },
          { label: metrics.mergedPulls, tone: 'positive' },
          { label: metrics.closedPulls, tone: 'idle' },
        ]}
      />
      <Lines
        label={metrics.pullsPerWeek}
        points={weeks.map(({ at, opened, merged, closed }) => ({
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
          { key: 'opened', tone: 'info', values: weeks.map(({ opened }) => opened) },
          { key: 'merged', tone: 'positive', values: weeks.map(({ merged }) => merged) },
          { key: 'closed', tone: 'idle', values: weeks.map(({ closed }) => closed) },
        ]}
        top={formats.number(most)}
      />
    </Section>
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
function Interactions({
  tasks,
  names,
}: {
  readonly tasks: readonly Task[];
  readonly names: Names;
}): ReactElement | null {
  const { metrics } = useWording();
  const verdicts = useVerdicts();
  const formats = useFormats();
  const { measured, opened } = measuredOf(tasks);
  if (opened === 0) return null;
  const recent = measured.slice(-RECENT);
  return (
    <Section title={metrics.interactionsPerPull}>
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
          <Lines
            label={metrics.interactionsPerPull}
            points={recent.map(({ task, pull, messages, answers }) => {
              const number = pull.url.split('/').at(-1) ?? '';
              return {
                key: pull.url,
                label: `#${number}: ${formats.number(messages + answers)}`,
                tip: (
                  <>
                    <Text size="small">{`#${number} · ${agentOf(task, names)}`}</Text>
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
            series={[
              { key: 'messages', tone: 'info', values: recent.map((one) => one.messages) },
              { key: 'answers', tone: 'amber', values: recent.map((one) => one.answers) },
            ]}
            top={formats.number(
              Math.max(...recent.flatMap(({ messages, answers }) => [messages, answers])),
            )}
          />
        </>
      )}
    </Section>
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

function usageOf(tasks: readonly Task[], names: Names): AgentUsage[] {
  const groups = new Map<string, AgentUsage>();
  for (const execution of tasks.flatMap((task) => task.executions)) {
    for (const call of execution.calls) {
      const runtime = [call.provider, call.model, call.effort].filter(Boolean).join(' · ');
      const id = JSON.stringify([call.agent, call.provider, call.model, call.effort]);
      const row = groups.get(id) ?? {
        id,
        agent: names(call.agent),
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
    (a, b) => b.input + b.output - (a.input + a.output) || a.agent.localeCompare(b.agent),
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
function Agents({
  tasks,
  names,
}: {
  readonly tasks: readonly Task[];
  readonly names: Names;
}): ReactElement {
  const { metrics } = useWording();
  const formats = useFormats();
  const agents = useMemo(() => usageOf(tasks, names), [tasks, names]);
  const repeated = (agent: string) => agents.filter((usage) => usage.agent === agent).length > 1;
  return (
    <Section title={metrics.byAgent}>
      <Legend
        items={[
          { label: metrics.input, tone: 'info' },
          { label: metrics.output, tone: 'amber' },
        ]}
      />
      <Ranking
        label={metrics.byAgent}
        rows={agents.map((usage) => {
          const metered = usage.measured > 0;
          const total = formats.compact(usage.input + usage.output);
          return {
            key: usage.id,
            name: repeated(usage.agent) ? `${usage.agent} · ${usage.runtime}` : usage.agent,
            value: metered ? total : '–',
            label: `${usage.agent}: ${metrics.tokens(total)}`,
            parts: metered
              ? [
                  { value: usage.input, tone: 'info' },
                  { value: usage.output, tone: 'amber' },
                ]
              : [],
            tip: <AgentDetails usage={usage} />,
          };
        })}
      />
    </Section>
  );
}

function History({ tasks }: { readonly tasks: readonly Task[] }): ReactElement {
  const { metrics } = useWording();
  const [limit, setLimit] = useState(PAGE);
  const longest = Math.max(1, ...tasks.map((task) => task.elapsedMs ?? 0));
  return (
    <Section title={metrics.history}>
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
    </Section>
  );
}

function MetricsBody({
  report,
  names,
}: {
  readonly report: MetricsReport;
  readonly names: Names;
}): ReactElement {
  const { metrics } = useWording();
  const { tasks } = report;
  if (tasks.length === 0) return <Text tone="faint">{metrics.empty}</Text>;
  return (
    <>
      <Overview report={report} />
      <Activity tasks={tasks} />
      <Pulls tasks={tasks} />
      {/* A iteração tem muitas mensagens da pessoa por natureza: só os fluxos medem a intervenção. */}
      <Interactions names={names} tasks={tasks.filter((task) => task.mode === 'flow')} />
      <Agents names={names} tasks={tasks} />
      <History tasks={tasks} />
    </>
  );
}

/**
 * As métricas de um projeto, por tarefa: a rosca dos desfechos com a aceitação e a mediana, o
 * calendário das tarefas por dia, os PRs abertos e mergeados por semana, as interações humanas por
 * PR, os tokens por agente (pelo nome) e o histórico, cada gráfico com os números ao passar o mouse. Com a janela aberta, se atualizam sozinhas.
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
  const state = useMetrics(project);
  const names = useMemo(() => {
    const known = new Map(agents.map((agent) => [agent.slug, agent.name]));
    return (slug: string) => known.get(slug) ?? slug;
  }, [agents]);
  return (
    <Stack align="stretch" gap="large">
      {state.status === 'loading' && <Text tone="faint">{loading}</Text>}
      {state.status === 'failed' && <Text tone="danger">{state.error.message}</Text>}
      {state.status === 'ready' && <MetricsBody names={names} report={state.report} />}
    </Stack>
  );
}
