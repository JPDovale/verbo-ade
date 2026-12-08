import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import {
  pullVerdict,
  type MetricsReport,
  type PullVerdict,
} from '../../../../shared/schemas/metrics.schema';
import type { RecordsRepository } from '../repositories/records.repository';

type Task = MetricsReport['tasks'][number];
type Reported = Task['executions'][number];
type Pull = Reported['pullRequests'][number];
type TaskPull = Task['pullRequests'][number];

const PRIORITY: readonly PullVerdict[] = [
  'reverted',
  'fixed',
  'needs-review',
  'open',
  'observing',
  'closed',
  'accepted',
];

/** O pior desfecho entre os PRs (sem PR nenhum, `no-pr`). */
function verdictOf(pulls: readonly Pick<Pull, 'verdict'>[]): PullVerdict {
  return PRIORITY.find((one) => pulls.some((pull) => pull.verdict === one)) ?? 'no-pr';
}

/** A primeira execução da cadeia: volta pelas anteriores enquanto elas estão no registro. */
function rootOf(execution: Reported, known: ReadonlyMap<string, Reported>): string {
  const seen = new Set<string>();
  let current = execution;
  for (
    let previous = current.previousExecutionId;
    previous !== undefined && !seen.has(previous);
    previous = current.previousExecutionId
  ) {
    const found = known.get(previous);
    if (found === undefined) break;
    seen.add(previous);
    current = found;
  }
  return current.executionId;
}

/** Se o PR diz mais que o outro do mesmo link: aberto pelo agente, ou com as interações medidas. */
function richer(pull: TaskPull, before: TaskPull): boolean {
  if (pull.openedByAgent !== before.openedByAgent) return pull.openedByAgent;
  return (
    before.humanInteractionsBeforeOpen === undefined &&
    pull.humanInteractionsBeforeOpen !== undefined
  );
}

/**
 * Os PRs da tarefa, um por link, das execuções e os gravados na própria tarefa (abertos num turno
 * que não virou execução): o que o agente abriu vence o que já existia.
 */
function pullsOf(executions: readonly Reported[], recorded: readonly TaskPull[]): TaskPull[] {
  const unique = new Map<string, TaskPull>();
  const fromRuns = executions.flatMap((run) =>
    run.pullRequests.map(({ callId: _call, ...pull }) => pull),
  );
  for (const pull of [...fromRuns, ...recorded]) {
    const before = unique.get(pull.url);
    if (before === undefined || richer(pull, before)) unique.set(pull.url, pull);
  }
  return [...unique.values()];
}

/**
 * Quanto os agentes trabalharam: a união dos intervalos das execuções (duas que se sobrepõem não
 * contam duas vezes), sem a espera pela pessoa entre elas.
 */
function workedOf(executions: readonly Reported[]): number | null {
  const spans = executions
    .flatMap((run) => {
      if (run.elapsedMs === null) return [];
      const start = Date.parse(run.startedAt);
      return [[start, start + run.elapsedMs] as const];
    })
    .toSorted(([a], [b]) => a - b);
  if (spans.length === 0) return null;
  let total = 0;
  let reach = Number.NEGATIVE_INFINITY;
  for (const [start, end] of spans) {
    total += Math.max(0, end - Math.max(start, reach));
    reach = Math.max(reach, end);
  }
  return total;
}

/** Como a tarefa anda: revisão, se revisou um PR; só iteração, iteração; uma delegação, fluxo. */
function modeOf(executions: readonly Reported[]): Task['mode'] {
  if (executions.some((run) => run.mode === 'review')) return 'review';
  return executions.every((run) => run.mode === 'iteration') ? 'iteration' : 'flow';
}

function taskOf(
  key: string,
  executions: readonly Reported[],
  recorded: readonly TaskPull[],
): Task | undefined {
  const sorted = executions.toSorted((a, b) => a.startedAt.localeCompare(b.startedAt));
  const [first] = sorted;
  if (first === undefined) return undefined;
  const pullRequests = pullsOf(sorted, recorded);
  const finished = sorted.every((run) => run.finishedAt !== null);
  return {
    taskId: key,
    mode: modeOf(sorted),
    startedAt: first.startedAt,
    finishedAt: finished ? (sorted.at(-1)?.finishedAt ?? null) : null,
    elapsedMs: workedOf(sorted),
    verdict: verdictOf(pullRequests),
    executions: sorted,
    pullRequests,
  };
}

/**
 * Apura os desfechos só com os arquivos do clone, inclusive sem sessão local ou GitHub, e conta por
 * tarefa: as execuções do mesmo fluxo de agentes (a sala da conversa que o começou) são uma tarefa
 * só. Conversas da pessoa com um agente numa worktree, sem delegação, são tarefas de iteração;
 * fora de uma worktree, não viram execução nem tarefa. A revisão de um PR por um agente é uma tarefa
 * com o desfecho do PR revisado, fora da contagem dos desfechos.
 */
export class ReportService {
  constructor(private readonly records: RecordsRepository) {}

  execute(project: string): Result<MetricsReport, AppError> {
    const runs = this.records.runs(project);
    if (!runs.ok) return runs;
    const executions: Reported[] = [];
    for (const run of runs.value) {
      const pullRequests: Pull[] = [];
      for (const pull of run.pullRequests) {
        const events = this.records.events(project, pull.url);
        if (!events.ok) return events;
        pullRequests.push({ ...pull, verdict: pullVerdict(events.value), events: events.value });
      }
      executions.push({ ...run, verdict: verdictOf(pullRequests), pullRequests });
    }
    const recorded = this.recorded(project);
    if (!recorded.ok) return recorded;
    const known = new Map(executions.map((run) => [run.executionId, run]));
    // A tarefa vem gravada na execução; num registro de antes dela, a cadeia das anteriores.
    const chains = Map.groupBy(executions, (run) => run.taskId ?? rootOf(run, known));
    const tasks = [...chains].flatMap(
      ([key, chain]) => taskOf(key, chain, recorded.value.get(key) ?? []) ?? [],
    );
    const summary: MetricsReport['summary'] = {};
    // A revisão não conta: o PR dela já conta na tarefa que o abriu.
    for (const task of tasks.filter((one) => one.mode !== 'review'))
      summary[task.verdict] = (summary[task.verdict] ?? 0) + 1;
    return ok({
      summary,
      tasks: tasks.toSorted((a, b) => b.startedAt.localeCompare(a.startedAt)),
    });
  }

  /** Os PRs gravados por tarefa, já com o desfecho de cada um. */
  private recorded(project: string): Result<Map<string, TaskPull[]>, AppError> {
    const pulls = this.records.taskPulls(project);
    if (!pulls.ok) return pulls;
    const byTask = new Map<string, TaskPull[]>();
    for (const { version: _version, taskId, ...pull } of pulls.value) {
      const events = this.records.events(project, pull.url);
      if (!events.ok) return events;
      const reported = { ...pull, verdict: pullVerdict(events.value), events: events.value };
      byTask.set(taskId, [...(byTask.get(taskId) ?? []), reported]);
    }
    return ok(byTask);
  }
}
