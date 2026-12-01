import { useState, type ReactElement } from 'react';
import type { MetricsReport } from '../../../../../shared/schemas/metrics.schema';
import { Fact } from '../../../design-system/patterns/fact.pattern';
import { Disclosure } from '../../../design-system/primitives/disclosure.primitive';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { Gauge } from '../../../design-system/primitives/gauge.primitive';
import { HoverCard } from '../../../design-system/primitives/hover-card.primitive';
import { Link } from '../../../design-system/primitives/link.primitive';
import { Proportion, type ChartTone } from '../../../design-system/primitives/proportion.primitive';
import { Slot } from '../../../design-system/primitives/slot.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useFormats } from '../hooks/use-formats.hook';
import { useVerdicts } from '../hooks/use-verdicts.hook';
import { useWording } from '../hooks/use-wording.hook';
import { PullComponent } from './pull.component';

type Task = MetricsReport['tasks'][number];
type Execution = Task['executions'][number];
type Call = Execution['calls'][number];

/** A cor de uma chamada na linha do tempo, pelo jeito que ela terminou (sem fim: rodando). */
const STATUS_TONES: Readonly<Record<NonNullable<Call['status']>, ChartTone>> = {
  succeeded: 'positive',
  failed: 'danger',
  interrupted: 'amber',
};

/** Onde cada chamada começa e quanto dura, medidos do início da execução. */
function spansOf(run: Execution): {
  readonly total: number;
  readonly calls: readonly {
    readonly call: Call;
    readonly offset: number;
    readonly length: number;
  }[];
} {
  const start = Date.parse(run.startedAt);
  const ends = run.calls.map((call) =>
    call.finishedAt === null ? Date.parse(call.startedAt) : Date.parse(call.finishedAt),
  );
  const total = Math.max(1, run.elapsedMs ?? Math.max(0, ...ends.map((end) => end - start)));
  return {
    total,
    calls: run.calls.map((call) => {
      const offset = Math.max(0, Date.parse(call.startedAt) - start);
      return { call, offset, length: call.durationMs ?? Math.max(0, total - offset) };
    }),
  };
}

/** O detalhe de uma chamada ao passar o mouse: onde rodou, quanto levou e quanto gastou. */
function CallDetails({
  call,
  route,
}: {
  readonly call: Call;
  readonly route: string;
}): ReactElement {
  const { metrics } = useWording();
  const formats = useFormats();
  const tokens = call.tokens;
  const failedRounds = call.evals.filter((round) => round.failed > 0).length;
  return (
    <>
      <Text size="small">{route}</Text>
      <Text size="small" tone="faint">
        {[call.provider, call.model, call.effort].filter(Boolean).join(' · ')}
      </Text>
      <Fact label={formats.duration(call.durationMs)}>
        {call.status === null ? metrics.running : metrics.callStatus[call.status]}
      </Fact>
      {tokens && (
        <>
          <Fact label={metrics.input}>{formats.number(tokens.input.total)}</Fact>
          <Fact label={metrics.output}>{formats.number(tokens.output)}</Fact>
          <Fact label={metrics.cacheRead}>{formats.number(tokens.input.cacheRead)}</Fact>
          <Fact label={metrics.cacheWrite}>
            {tokens.input.cacheWrite === null ? '–' : formats.number(tokens.input.cacheWrite)}
          </Fact>
        </>
      )}
      <Text size="small" tone="faint">
        {metrics.measured(formats.number(call.measuredTurns), formats.number(call.turns))}
      </Text>
      {call.evals.length > 0 && (
        <Text size="small" tone="faint">
          {metrics.evalRounds(formats.number(call.evals.length), formats.number(failedRounds))}
        </Text>
      )}
    </>
  );
}

/** As chamadas da execução numa linha do tempo, cada uma na cor de como terminou. */
function Timeline({ run }: { readonly run: Execution }): ReactElement {
  const formats = useFormats();
  const names = new Map(run.calls.map((call) => [call.id, call.agent]));
  const spans = spansOf(run);
  return (
    <>
      {spans.calls.map(({ call, offset, length }) => {
        const parent = names.get(call.parentId ?? 0);
        const route = parent === undefined ? call.agent : `${parent} → ${call.agent}`;
        const tone = call.status === null ? 'idle' : STATUS_TONES[call.status];
        return (
          <HoverCard content={<CallDetails call={call} route={route} />} key={call.id} layout="row">
            <Stack align="stretch" fill gap="hair">
              <Stack align="center" direction="row" gap="small">
                <Text inline size="small" tone="muted">
                  {route}
                </Text>
                <Spacer />
                <Text inline size="small" tone="faint">
                  {formats.duration(call.durationMs)}
                </Text>
              </Stack>
              <Proportion
                label={`${route} · ${formats.duration(call.durationMs)}`}
                max={spans.total}
                parts={[
                  { value: offset, tone: 'none' },
                  { value: length, tone },
                ]}
              />
            </Stack>
          </HoverCard>
        );
      })}
    </>
  );
}

/** As execuções da tarefa, cada uma com a linha do tempo dela (uma só: só a linha do tempo). */
function Rounds({ task }: { readonly task: Task }): ReactElement {
  const { metrics } = useWording();
  const formats = useFormats();
  const [only] = task.executions;
  if (task.executions.length === 1 && only !== undefined) return <Timeline run={only} />;
  return (
    <>
      {task.executions.map((run, index) => (
        <Stack align="stretch" gap="tiny" key={run.executionId}>
          <Text size="small" tone="faint">
            {metrics.round(
              formats.number(index + 1),
              formats.date(Date.parse(run.startedAt)),
              formats.duration(run.elapsedMs),
            )}
          </Text>
          <Timeline run={run} />
        </Stack>
      ))}
    </>
  );
}

/** O agente que começou a tarefa e, numa iteração (a pessoa com ele, sem orquestrador), a marca. */
function Who({ task }: { readonly task: Task }): ReactElement {
  const { metrics } = useWording();
  return (
    <>
      <Text inline size="small">
        {agentOf(task)}
      </Text>
      {task.mode === 'iteration' && (
        <Text inline size="small" tone="faint">
          {metrics.iteration}
        </Text>
      )}
    </>
  );
}

/** O agente que começou a tarefa (sem chamada, o começo do id). */
function agentOf(task: Task): string {
  return task.executions[0]?.calls[0]?.agent ?? task.taskId.slice(0, 8);
}

/**
 * Uma tarefa no histórico: fechada, uma linha com o desfecho, o agente, quando começou e quanto
 * trabalhou perto da mais longa, com o PR no fim. Aberta, as execuções dela (cada uma com a linha do
 * tempo das chamadas, na cor de como terminaram, com os detalhes ao passar o mouse) e os PRs.
 */
export function TaskComponent({
  task,
  longest,
}: {
  readonly task: Task;
  /** A duração da tarefa mais longa: a barra de cada uma se mede por ela. */
  readonly longest: number;
}): ReactElement {
  const { metrics } = useWording();
  const verdicts = useVerdicts();
  const formats = useFormats();
  const [open, setOpen] = useState(false);
  const when = formats.date(Date.parse(task.startedAt));
  const took = formats.duration(task.elapsedMs);
  const calls = task.executions.reduce((total, run) => total + run.calls.length, 0);
  const rounds = task.executions.length;
  const who = task.mode === 'iteration' ? [agentOf(task), metrics.iteration] : [agentOf(task)];
  return (
    <Disclosure
      action={
        task.pullRequests.length > 0 ? (
          <Stack align="center" direction="row" gap="none">
            {task.pullRequests.map((pull) => (
              <PullComponent compact key={pull.url} pull={pull} />
            ))}
          </Stack>
        ) : (
          <Slot />
        )
      }
      label={[...who, when, verdicts.label(task.verdict)].join(' · ')}
      onToggle={() => setOpen((before) => !before)}
      open={open}
      summary={
        <>
          <Dot label={verdicts.label(task.verdict)} tone={verdicts.tone(task.verdict)} />
          <Text inline numeric size="small" tone="faint">
            {when}
          </Text>
          <Who task={task} />
          <Spacer />
          <Gauge max={longest} value={task.elapsedMs ?? 0}>
            {took}
          </Gauge>
        </>
      }
    >
      <Text size="small" tone="faint">
        {[
          verdicts.label(task.verdict),
          metrics.executionCount(rounds, formats.number(rounds)),
          metrics.calls(calls, formats.number(calls)),
        ].join(' · ')}
      </Text>
      <Rounds task={task} />
      {task.pullRequests.map((pull) => (
        <Stack align="stretch" gap="hair" key={pull.url}>
          <PullComponent pull={pull} />
          {pull.events.flatMap(({ kind, evidence }) =>
            kind === 'reverted' || kind === 'fixed' ? (
              <Link href={evidence} key={`${kind}:${evidence}`}>
                {metrics.events[kind]}
              </Link>
            ) : (
              []
            ),
          )}
        </Stack>
      ))}
    </Disclosure>
  );
}
