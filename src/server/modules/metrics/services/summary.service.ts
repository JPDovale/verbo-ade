import { validTimezone } from '../../../../shared/kernel/cron';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type {
  MetricsReport,
  MetricsSummary,
  PullVerdict,
} from '../../../../shared/schemas/metrics.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { ReportService } from './report.service';

type Task = MetricsReport['tasks'][number];
type Call = Task['executions'][number]['calls'][number];
type Counted = MetricsSummary['overview']['verdicts'];
type Usage = MetricsSummary['agents'][number];
type Week = MetricsSummary['weeks']['points'][number];

/** Quantas tarefas o histórico traz quando não se diz quantas. */
const PAGE = 15;
/** Quantas semanas o calendário mostra, e quantos PRs o gráfico das interações. */
const WEEKS = 53;
const RECENT = 20;
/** Quantas semanas o gráfico dos PRs abertos e mergeados mostra. */
const PULL_WEEKS = 12;
const HALF_DAY = 43_200_000;
const DAY = 86_400_000;
const WEEK = 7 * DAY;

/** A ordem da legenda dos desfechos: do melhor ao que nem teve PR. */
const ORDER: readonly PullVerdict[] = [
  'accepted',
  'observing',
  'open',
  'needs-review',
  'fixed',
  'reverted',
  'closed',
  'no-pr',
];

/** Os tons do calendário com alguma coisa, do dia mais vazio ao mais cheio. */
const LIT = [1, 2, 3, 4] as const;

/** O dia de um instante no fuso (`2026-11-29`). */
type DayOf = (at: number) => string;

function dayOf(timeZone: string): DayOf {
  const format = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return (at) => format.format(at);
}

/** O dia da semana (0 é domingo) de um dia `2026-11-29`. */
function weekdayOf(day: string): number {
  const [year = 1970, month = 1, date = 1] = day.split('-').map(Number);
  return (((Math.floor(Date.UTC(year, month - 1, date) / DAY) + 4) % 7) + 7) % 7;
}

/** Quantas de cada desfecho, na ordem da legenda (só as que aparecem). */
function countsOf(tasks: readonly Pick<Task, 'verdict'>[]): Counted {
  const counts = new Map<PullVerdict, number>();
  for (const task of tasks) counts.set(task.verdict, (counts.get(task.verdict) ?? 0) + 1);
  return ORDER.flatMap((verdict) => {
    const count = counts.get(verdict) ?? 0;
    return count === 0 ? [] : [{ verdict, count }];
  });
}

/** A mediana do tempo de trabalho das tarefas (sem a espera pela pessoa entre execuções). */
function medianOf(tasks: readonly Task[]): number | null {
  const sorted = tasks.flatMap((task) => task.elapsedMs ?? []).toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const center = sorted[middle];
  if (center === undefined) return null;
  if (sorted.length % 2 === 1) return center;
  return (center + (sorted[middle - 1] ?? center)) / 2;
}

function overviewOf(report: MetricsReport): MetricsSummary['overview'] {
  const { summary, tasks } = report;
  const accepted = summary.accepted ?? 0;
  const settled = accepted + (summary.fixed ?? 0) + (summary.reverted ?? 0);
  return {
    total: tasks.length,
    verdicts: countsOf(tasks),
    acceptance: settled === 0 ? null : accepted / settled,
    medianMs: medianOf(tasks),
  };
}

/** Os dias do calendário, do mais velho a hoje, um instante de cada (meio em meio dia). */
function calendarOf(now: number, day: DayOf): { readonly day: string; readonly at: number }[] {
  const weekday = weekdayOf(day(now));
  const count = (WEEKS - 1) * 7 + weekday + 1;
  const days: { day: string; at: number }[] = [];
  const seen = new Set<string>();
  for (let at = now; days.length < count; at -= HALF_DAY) {
    const key = day(at);
    if (seen.has(key)) continue;
    seen.add(key);
    days.unshift({ day: key, at });
  }
  return days;
}

/** O tom de um dia pela fração do dia mais cheio (nada é 0; qualquer coisa, ao menos 1). */
function levelOf(count: number, most: number): MetricsSummary['days'][number]['level'] {
  if (count === 0) return 0;
  const step = Math.ceil((count / Math.max(1, most)) * LIT.length) - 1;
  return LIT[Math.min(LIT.length - 1, Math.max(0, step))] ?? 4;
}

function daysOf(tasks: readonly Task[], now: number, day: DayOf): MetricsSummary['days'] {
  const byDay = Map.groupBy(tasks, (task) => day(Date.parse(task.startedAt)));
  const calendar = calendarOf(now, day);
  const most = Math.max(1, ...calendar.map((one) => byDay.get(one.day)?.length ?? 0));
  return calendar.map((one) => {
    const started = byDay.get(one.day) ?? [];
    return {
      ...one,
      total: started.length,
      level: levelOf(started.length, most),
      verdicts: countsOf(started),
    };
  });
}

/** A meia-noite do domingo desta semana no fuso: o primeiro instante do dia dele. */
function sundayOf(now: number, day: DayOf): number {
  const today = day(now);
  const sunday = calendarOf(now, day).at(-1 - weekdayOf(today))?.day ?? today;
  let low = now - 9 * DAY;
  let high = now;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (day(middle) >= sunday) high = middle;
    else low = middle;
  }
  return high;
}

/**
 * As últimas semanas: os PRs que os agentes abriram (pelo começo da tarefa), os mergeados (pelo
 * evento do merge) e os fechados sem merge (pelo último fechamento: um PR reaberto e fechado de novo
 * conta uma vez, na semana em que fechou por último).
 */
function weeksOf(tasks: readonly Task[], now: number, day: DayOf): MetricsSummary['weeks'] {
  const first = sundayOf(now, day) - (PULL_WEEKS - 1) * WEEK;
  const points: Week[] = Array.from({ length: PULL_WEEKS }, (_, index) => ({
    at: first + index * WEEK,
    opened: 0,
    merged: 0,
    closed: 0,
  }));
  const add = (at: string | undefined, key: 'opened' | 'merged' | 'closed'): void => {
    const index = at === undefined ? -1 : Math.floor((Date.parse(at) - first) / WEEK);
    const week = points[index];
    if (week) points[index] = { ...week, [key]: week[key] + 1 };
  };
  for (const task of tasks) {
    for (const pull of task.pullRequests.filter((one) => one.openedByAgent)) {
      add(task.startedAt, 'opened');
      add(pull.events.find(({ kind }) => kind === 'merged')?.at, 'merged');
      // O GitHub fecha também o PR que mergeia: o fechamento só conta no PR sem merge.
      const closed = pull.events.findLast(({ kind }) => kind === 'closed');
      if (pull.verdict === 'closed') add(closed?.at, 'closed');
    }
  }
  const top = Math.max(
    0,
    ...points.flatMap(({ opened, merged, closed }) => [opened, merged, closed]),
  );
  return { top, points };
}

/** O agente que começou a tarefa (sem chamada, nenhum). */
function starterOf(task: Task): string | null {
  return task.executions[0]?.calls[0]?.agent ?? null;
}

/**
 * Quantas vezes a pessoa interveio até cada PR aberto por um agente, só nos fluxos (a iteração tem
 * mensagens da pessoa por natureza): os mais recentes, do mais velho ao mais novo.
 */
function interactionsOf(tasks: readonly Task[]): MetricsSummary['interactions'] {
  const opened = tasks
    .filter((task) => task.mode === 'flow')
    .toSorted((a, b) => a.startedAt.localeCompare(b.startedAt))
    .flatMap((task) =>
      task.pullRequests.filter((pull) => pull.openedByAgent).map((pull) => ({ task, pull })),
    );
  const pulls = opened
    .flatMap(({ task, pull }) => {
      const counted = pull.humanInteractionsBeforeOpen;
      if (counted === undefined) return [];
      return [
        {
          url: pull.url,
          number: Number(pull.url.split('/').at(-1)),
          agent: starterOf(task),
          taskId: task.taskId,
          messages: counted.messages,
          answers: counted.answers,
          verdict: pull.verdict,
        },
      ];
    })
    .slice(-RECENT);
  const top = Math.max(0, ...pulls.flatMap(({ messages, answers }) => [messages, answers]));
  return { opened: opened.length, top, pulls };
}

/** Soma uma chamada nos números do agente (sem telemetria, os tokens ficam como estão). */
function added(row: Usage, call: Call): Usage {
  const { tokens } = call;
  return {
    ...row,
    calls: row.calls + 1,
    failed: row.failed + Number(call.status === 'failed'),
    turns: row.turns + call.turns,
    measured: row.measured + call.measuredTurns,
    input: row.input + (tokens?.input.total ?? 0),
    output: row.output + (tokens?.output ?? 0),
    cacheRead: row.cacheRead + (tokens?.input.cacheRead ?? 0),
    cacheWrite: row.cacheWrite + (tokens?.input.cacheWrite ?? 0),
  };
}

/** Os tokens de cada agente e runtime, do que mais gastou ao que menos (empate: pelo agente). */
function agentsOf(tasks: readonly Task[]): MetricsSummary['agents'] {
  const groups = new Map<string, Usage>();
  for (const call of tasks.flatMap((task) => task.executions.flatMap((run) => run.calls))) {
    const id = JSON.stringify([call.agent, call.provider, call.model, call.effort]);
    const row = groups.get(id) ?? {
      id,
      agent: call.agent,
      runtime: [call.provider, call.model, call.effort].filter(Boolean).join(' · '),
      repeated: false,
      calls: 0,
      failed: 0,
      turns: 0,
      measured: 0,
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
    };
    groups.set(id, added(row, call));
  }
  const rows = [...groups.values()];
  const runtimes = Map.groupBy(rows, (row) => row.agent);
  return rows
    .map((row) => ({ ...row, repeated: (runtimes.get(row.agent)?.length ?? 0) > 1 }))
    .toSorted(
      (a, b) => b.input + b.output - (a.input + a.output) || a.agent.localeCompare(b.agent),
    );
}

/** Uma página do histórico, com quem começou cada tarefa e as chamadas e rodadas já contadas. */
function historyOf(tasks: readonly Task[], limit: number): MetricsSummary['history'] {
  return {
    total: tasks.length,
    longest: Math.max(1, ...tasks.map((task) => task.elapsedMs ?? 0)),
    tasks: tasks.slice(0, limit).map((task) => ({
      ...task,
      agent: starterOf(task),
      calls: task.executions.flatMap((run) => run.calls).length,
      executions: task.executions.map((run) => ({
        ...run,
        calls: run.calls.map((call) => ({
          ...call,
          failedRounds: call.evals.filter((round) => round.failed > 0).length,
        })),
      })),
    })),
  };
}

/**
 * As métricas de um projeto já apuradas para a janela: o cliente (local ou remoto) só as desenha. O
 * calendário e as semanas são as do fuso de quem pede, contadas a partir de agora.
 */
export class SummaryService {
  constructor(
    private readonly report: ReportService,
    private readonly clock: ClockProvider,
  ) {}

  execute(project: string, timeZone: string, limit = PAGE): Result<MetricsSummary, AppError> {
    if (!validTimezone(timeZone))
      return fail({ code: 'invalid-time-zone', message: `Fuso desconhecido: ${timeZone}.` });
    const report = this.report.execute(project);
    if (!report.ok) return report;
    const now = this.clock.now();
    if (!now.ok) return now;
    const at = Date.parse(now.value);
    const day = dayOf(timeZone);
    const { summary, tasks } = report.value;
    // As revisões ficam fora das contas das tarefas (o PR revisado conta na tarefa que o abriu); os
    // tokens e o histórico as têm.
    const counted = tasks.filter((task) => task.mode !== 'review');
    return ok({
      overview: overviewOf({ summary, tasks: counted }),
      days: daysOf(counted, at, day),
      weeks: weeksOf(counted, at, day),
      interactions: interactionsOf(counted),
      agents: agentsOf(tasks),
      history: historyOf(tasks, limit),
    });
  }
}
