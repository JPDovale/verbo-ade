import { assert, describe, expect, test } from 'vitest';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { AppError } from '../../../../shared/kernel/error';
import type { MetricsReport } from '../../../../shared/schemas/metrics.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordsRepository } from '../repositories/records.repository';
import { ReportService } from './report.service';
import { SummaryService } from './summary.service';

type Task = MetricsReport['tasks'][number];
type Call = Task['executions'][number]['calls'][number];
type Pull = Task['pullRequests'][number];

/** O relatório pronto, sem passar pelos arquivos do projeto. */
class ReadyReport extends ReportService {
  constructor(private readonly ready: MetricsReport) {
    super(new RecordsRepository(new FsAdapter('/')));
  }

  override execute(): Result<MetricsReport, AppError> {
    return ok(this.ready);
  }
}

const NOW = '2026-11-26T12:00:00.000Z';

function call(agent: string, model: string, status: Call['status']): Call {
  return {
    id: 1,
    parentId: null,
    agent,
    provider: 'harness',
    model,
    effort: 'high',
    startedAt: '2026-11-24T10:00:00.000Z',
    finishedAt: '2026-11-24T10:01:00.000Z',
    durationMs: 60_000,
    status,
    turns: 4,
    measuredTurns: 3,
    tokens: { input: { total: 100, cacheRead: 10, cacheWrite: null }, output: 20 },
    evals: [
      { passed: 1, failed: 1 },
      { passed: 2, failed: 0 },
    ],
  };
}

function pull(number: number, verdict: Pull['verdict'], events: Pull['events']): Pull {
  return {
    url: `https://github.com/ana/loja/pull/${String(number)}`,
    openedByAgent: true,
    humanInteractionsBeforeOpen: { messages: number, answers: 1 },
    verdict,
    events,
  };
}

/** Uma tarefa de uma execução só, com as chamadas e os PRs dados. */
interface Shape {
  readonly id: string;
  readonly startedAt: string;
  readonly elapsedMs: number;
  readonly verdict: Task['verdict'];
  readonly calls: readonly Call[];
  readonly pulls: readonly Pull[];
}

function task({ id, startedAt, elapsedMs, verdict, calls, pulls }: Shape): Task {
  return {
    taskId: id.repeat(32),
    mode: 'flow',
    startedAt,
    finishedAt: startedAt,
    elapsedMs,
    verdict,
    executions: [
      {
        version: 1,
        executionId: id.repeat(32),
        startedAt,
        finishedAt: startedAt,
        elapsedMs,
        calls: [...calls],
        pullRequests: [],
        verdict,
      },
    ],
    pullRequests: [...pulls],
  };
}

const MERGED = pull(7, 'accepted', [
  {
    version: 1,
    pullRequest: 'https://github.com/ana/loja/pull/7',
    at: '2026-11-25T09:00:00.000Z',
    kind: 'merged',
    evidence: 'https://github.com/ana/loja/pull/7',
  },
]);
const CLOSED = pull(9, 'closed', [
  {
    version: 1,
    pullRequest: 'https://github.com/ana/loja/pull/9',
    at: '2026-11-25T10:00:00.000Z',
    kind: 'closed',
    evidence: 'https://github.com/ana/loja/pull/9',
  },
]);

/** Da mais nova à mais velha, como o relatório as entrega. */
const REPORT: MetricsReport = {
  summary: { accepted: 1, closed: 1, 'no-pr': 1 },
  tasks: [
    task({
      id: 'c',
      startedAt: '2026-11-26T08:00:00.000Z',
      elapsedMs: 30_000,
      verdict: 'no-pr',
      calls: [call('dev', 'large', 'failed')],
      pulls: [],
    }),
    task({
      id: 'b',
      startedAt: '2026-11-24T08:00:00.000Z',
      elapsedMs: 90_000,
      verdict: 'closed',
      calls: [call('dev', 'small', 'succeeded')],
      pulls: [CLOSED],
    }),
    task({
      id: 'a',
      startedAt: '2026-11-24T07:00:00.000Z',
      elapsedMs: 60_000,
      verdict: 'accepted',
      calls: [call('qa', 'large', null)],
      pulls: [MERGED],
    }),
  ],
};

const summary = (limit?: number) =>
  new SummaryService(new ReadyReport(REPORT), new FixedMock(NOW)).execute(
    '/loja',
    'America/Sao_Paulo',
    limit,
  );

describe('SummaryService', () => {
  test('[SUMM0-BUS-U01] the overview counts the verdicts in the legend order, the acceptance and the median', () => {
    const answer = summary();
    expect(answer.ok && answer.value.overview).toStrictEqual({
      total: 3,
      verdicts: [
        { verdict: 'accepted', count: 1 },
        { verdict: 'closed', count: 1 },
        { verdict: 'no-pr', count: 1 },
      ],
      acceptance: 1,
      medianMs: 60_000,
    });
  });

  test('[SUMM0-BUS-U02] the calendar ends today in the asked zone, lit by the busiest day', () => {
    const answer = summary();
    const days = answer.ok && answer.value.days;
    expect(days && days.length).toBe(369);
    expect(days && days.slice(-3)).toStrictEqual([
      {
        day: '2026-11-24',
        at: Date.parse('2026-11-25T00:00:00.000Z'),
        total: 2,
        level: 4,
        verdicts: [
          { verdict: 'accepted', count: 1 },
          { verdict: 'closed', count: 1 },
        ],
      },
      {
        day: '2026-11-25',
        at: Date.parse('2026-11-26T00:00:00.000Z'),
        total: 0,
        level: 0,
        verdicts: [],
      },
      {
        day: '2026-11-26',
        at: Date.parse(NOW),
        total: 1,
        level: 2,
        verdicts: [{ verdict: 'no-pr', count: 1 }],
      },
    ]);
  });

  test('[SUMM0-BUS-U03] this week counts the opened, the merged and the closed without merge pulls', () => {
    const answer = summary();
    const weeks = answer.ok && answer.value.weeks;
    expect(weeks && weeks.top).toBe(2);
    expect(weeks && weeks.points.length).toBe(12);
    expect(weeks && weeks.points.at(-1)).toStrictEqual({
      at: Date.parse('2026-11-22T03:00:00.000Z'),
      opened: 2,
      merged: 1,
      closed: 1,
    });
  });

  test('[SUMM0-BUS-U04] the interactions follow the pulls from the oldest, with the number and who started', () => {
    const answer = summary();
    expect(answer.ok && answer.value.interactions).toStrictEqual({
      opened: 2,
      top: 9,
      pulls: [
        {
          url: 'https://github.com/ana/loja/pull/7',
          number: 7,
          agent: 'qa',
          taskId: 'a'.repeat(32),
          messages: 7,
          answers: 1,
          verdict: 'accepted',
        },
        {
          url: 'https://github.com/ana/loja/pull/9',
          number: 9,
          agent: 'dev',
          taskId: 'b'.repeat(32),
          messages: 9,
          answers: 1,
          verdict: 'closed',
        },
      ],
    });
  });

  test('[SUMM0-BUS-U05] the agents add up per runtime, the most tokens first, marking a repeated agent', () => {
    const answer = summary();
    const agents = answer.ok && answer.value.agents;
    expect(
      agents &&
        agents.map(({ agent, runtime, repeated, calls, failed }) => ({
          agent,
          runtime,
          repeated,
          calls,
          failed,
        })),
    ).toStrictEqual([
      { agent: 'dev', runtime: 'harness · large · high', repeated: true, calls: 1, failed: 1 },
      { agent: 'dev', runtime: 'harness · small · high', repeated: true, calls: 1, failed: 0 },
      { agent: 'qa', runtime: 'harness · large · high', repeated: false, calls: 1, failed: 0 },
    ]);
    expect(agents && agents[0]).toStrictEqual({
      id: JSON.stringify(['dev', 'harness', 'large', 'high']),
      agent: 'dev',
      runtime: 'harness · large · high',
      repeated: true,
      calls: 1,
      failed: 1,
      turns: 4,
      measured: 3,
      input: 100,
      output: 20,
      cacheRead: 10,
      cacheWrite: 0,
    });
  });

  test('[SUMM0-BUS-U06] the history is a page of the newest tasks, with the calls and failed rounds counted', () => {
    const answer = summary(1);
    const history = answer.ok && answer.value.history;
    expect(history && [history.total, history.longest, history.tasks.length]).toStrictEqual([
      3, 90_000, 1,
    ]);
    const [first] = (history && history.tasks) || [];
    expect(first && [first.taskId, first.agent, first.calls]).toStrictEqual([
      'c'.repeat(32),
      'dev',
      1,
    ]);
    expect(first && first.executions[0]?.calls[0]?.failedRounds).toBe(1);
  });

  test('[SUMM0-BUS-U07] an unknown zone is refused', () => {
    const answer = new SummaryService(new ReadyReport(REPORT), new FixedMock(NOW)).execute(
      '/loja',
      'Mars/Base',
    );
    expect(answer).toStrictEqual({
      ok: false,
      error: { code: 'invalid-time-zone', message: 'Fuso desconhecido: Mars/Base.' },
    });
  });

  test('[SUMM0-BUS-U08] a review stays out of the task counts, the calendar and the pulls, but its tokens and its line in the history stay', () => {
    const review: Task = {
      ...task({
        id: 'd',
        startedAt: '2026-11-26T09:00:00.000Z',
        elapsedMs: 10_000,
        verdict: 'accepted',
        calls: [call('regulus', 'large', 'succeeded')],
        pulls: [{ ...MERGED, openedByAgent: false }],
      }),
      mode: 'review',
    };
    const reviewed = { ...REPORT, tasks: [review, ...REPORT.tasks] };
    const answer = new SummaryService(new ReadyReport(reviewed), new FixedMock(NOW)).execute(
      '/loja',
      'America/Sao_Paulo',
    );
    const before = summary();
    assert(answer.ok && before.ok);
    expect(answer.value.overview).toStrictEqual(before.value.overview);
    expect(answer.value.days).toStrictEqual(before.value.days);
    expect(answer.value.weeks).toStrictEqual(before.value.weeks);
    expect(answer.value.agents.map((row) => row.agent)).toContain('regulus');
    expect(answer.value.history.tasks.map((one) => one.mode)).toStrictEqual([
      'review',
      'flow',
      'flow',
      'flow',
    ]);
  });
});
