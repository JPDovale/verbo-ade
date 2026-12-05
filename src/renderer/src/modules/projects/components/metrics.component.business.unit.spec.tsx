import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { MetricsSummary } from '../../../../../shared/schemas/metrics.schema';
import { MetricsComponent } from './metrics.component';

const at = '2026-11-29T12:00:00Z';
const pull = 'https://github.com/ana/loja/pull/7';
const DAY = 86_400_000;
const WEEK = 7 * DAY;
const LAST = Date.parse('2026-12-01T12:00:00Z');
const COUNT = 52 * 7 + 3;
type Task = MetricsSummary['history']['tasks'][number];

const accepted: Task = {
  taskId: 'a'.repeat(32),
  agent: 'polaris',
  calls: 1,
  mode: 'flow',
  startedAt: at,
  finishedAt: at,
  elapsedMs: 60_000,
  verdict: 'accepted',
  executions: [
    {
      version: 1,
      executionId: 'a'.repeat(32),
      startedAt: at,
      finishedAt: at,
      elapsedMs: 60_000,
      verdict: 'accepted',
      calls: [
        {
          id: 1,
          parentId: null,
          agent: 'polaris',
          provider: 'harness',
          model: 'large',
          effort: 'high',
          startedAt: at,
          finishedAt: at,
          durationMs: 60_000,
          status: 'succeeded',
          turns: 1,
          measuredTurns: 1,
          tokens: { input: { total: 12, cacheRead: 4, cacheWrite: null }, output: 3 },
          evals: [],
          failedRounds: 0,
        },
      ],
      pullRequests: [
        { url: pull, callId: 1, openedByAgent: true, verdict: 'accepted', events: [] },
      ],
    },
  ],
  pullRequests: [{ url: pull, openedByAgent: true, verdict: 'accepted', events: [] }],
};

const days: MetricsSummary['days'] = Array.from<unknown, MetricsSummary['days'][number]>(
  { length: COUNT },
  (_, index) => ({
    day: String(index),
    at: LAST - (COUNT - 1 - index) * DAY,
    total: 0,
    level: 0,
    verdicts: [],
  }),
).with(COUNT - 5, {
  day: 'busy',
  at: LAST - 4 * DAY,
  total: 1,
  level: 4,
  verdicts: [{ verdict: 'fixed', count: 1 }],
});

/** As métricas de duas tarefas (uma aceita, outra corrigida depois do merge), como o servidor as apura. */
const summary: MetricsSummary = {
  overview: {
    total: 2,
    verdicts: [
      { verdict: 'accepted', count: 1 },
      { verdict: 'fixed', count: 1 },
    ],
    acceptance: 0.5,
    medianMs: 90_000,
  },
  days,
  weeks: {
    top: 1,
    points: Array.from({ length: 12 }, (_, index) => ({
      at: Date.parse('2026-11-29T12:00:00Z') - (11 - index) * WEEK,
      opened: 0,
      merged: 0,
      closed: 0,
    })).with(11, {
      at: Date.parse('2026-11-29T12:00:00Z'),
      opened: 1,
      merged: 1,
      closed: 1,
    }),
  },
  interactions: {
    opened: 2,
    top: 2,
    pulls: [
      {
        url: 'https://github.com/ana/loja/pull/8',
        number: 8,
        agent: 'polaris',
        taskId: 'b'.repeat(32),
        messages: 2,
        answers: 1,
        verdict: 'fixed',
      },
    ],
  },
  agents: [
    {
      id: JSON.stringify(['polaris', 'harness', 'large', 'high']),
      agent: 'polaris',
      runtime: 'harness · large · high',
      repeated: false,
      calls: 2,
      failed: 0,
      turns: 2,
      measured: 2,
      input: 24,
      output: 6,
      cacheRead: 8,
      cacheWrite: 0,
    },
  ],
  history: { total: 2, longest: 120_000, tasks: [accepted] },
};
const polaris: Agent = {
  slug: 'polaris',
  name: 'Revisora',
  description: '',
  codename: 'Polaris',
  runtime: {
    provider: 'harness',
    model: 'large',
    reasoningEffort: 'high',
    approvalPolicy: 'on-request',
    sandbox: 'workspace-write',
  },
  systemPrompt: '',
};

/** A ponte respondendo as métricas dadas e anotando o que a janela pediu. */
function answering(shown: MetricsSummary): unknown[] {
  const asked: unknown[] = [];
  window.verbo = bridgeOf(verboContracts, (_channel, input) => {
    asked.push(input);
    return Promise.resolve(ok(shown));
  });
  return asked;
}

describe('MetricsComponent', () => {
  test('[METR0-BUS-U01] leads with the outcomes around the task count, acceptance and the median duration, and keeps the PR one click away', async () => {
    document.documentElement.lang = 'en';
    answering(summary);
    const view = within(render(<MetricsComponent project="/loja" />).container);
    expect((await view.findByText('50%')).textContent).toBe('50%');
    expect(view.getByText('1 min 30 s').textContent).toBe('1 min 30 s');
    const outcomes = view.getByRole('figure', { name: 'Accepted 1, Fixed after merge 1' });
    expect(within(outcomes).getByText('2').textContent).toBe('2');
    expect(view.getByText('Median duration').textContent).toBe('Median duration');
    const [details] = view.getAllByRole('button', { name: /^polaris · .* · Accepted$/ });
    fireEvent.click(details ?? document.body);
    expect(
      view.getAllByRole('link', { name: 'Open pull request #7' }).at(-1)?.getAttribute('href'),
    ).toBe(pull);
  });

  test('[METR0-BUS-U02] lays the tasks of the last year out in a calendar, each day with its numbers on hover', async () => {
    document.documentElement.lang = 'en';
    answering(summary);
    const view = within(render(<MetricsComponent project="/loja" />).container);
    const calendar = await view.findByRole('figure', { name: 'Tasks per day' });
    expect(within(calendar).getAllByRole('button').length).toBe(52 * 7 + 3);
    fireEvent.focus(within(calendar).getByRole('button', { name: '11/27: 1 task' }));
    const tip = within(view.getByRole('tooltip'));
    expect(tip.getByText('Fixed after merge', { selector: 'span' }).textContent).toBe(
      'Fixed after merge',
    );
  });

  test('[METR0-BUS-U03] puts each agent’s tokens on one scale, name, bar and total in a row, with the details on hover', async () => {
    document.documentElement.lang = 'en';
    answering(summary);
    const view = within(render(<MetricsComponent project="/loja" />).container);
    const row = await view.findByRole('button', { name: 'polaris: 30 tokens' });
    expect(within(row).getByText('30').textContent).toBe('30');
    fireEvent.focus(row);
    const card = within(view.getByRole('tooltip'));
    expect(card.getByText('2 calls · 0 failures').textContent).toBe('2 calls · 0 failures');
  });

  test('[METR0-BUS-U04] without tasks, says there is nothing recorded yet', async () => {
    document.documentElement.lang = 'pt';
    answering({
      ...summary,
      overview: { total: 0, verdicts: [], acceptance: null, medianMs: null },
    });
    const view = within(render(<MetricsComponent project="/loja" />).container);
    const empty = 'Este projeto ainda não tem tarefas concluídas registradas.';
    expect((await view.findByText(empty)).textContent).toBe(empty);
  });

  test('[METR0-BUS-U05] draws the messages and the answers behind each PR an agent opened as lines, one point per PR', async () => {
    document.documentElement.lang = 'en';
    answering(summary);
    const view = within(render(<MetricsComponent project="/loja" />).container);
    const chart = await view.findByRole('figure', { name: 'Human interactions per PR' });
    const [point] = within(chart).getAllByRole('button');
    expect(point?.getAttribute('aria-label')).toBe('#8: 3');
    expect(view.queryByRole('button', { name: 'Reload metrics' })).toBe(null);
  });

  test('[METR0-BUS-U06] draws the PRs the agents opened against the merged and the closed unmerged ones, one point per week of the last twelve', async () => {
    document.documentElement.lang = 'en';
    answering(summary);
    const view = within(render(<MetricsComponent project="/loja" />).container);
    const chart = await view.findByRole('figure', {
      name: 'PRs opened, merged and closed per week',
    });
    const weeks = within(chart).getAllByRole('button');
    expect(weeks).toHaveLength(12);
    expect(weeks.at(-1)?.getAttribute('aria-label')).toBe(
      'Week of 11/29: Opened 1, Merged 1, Closed unmerged 1',
    );
  });

  test('[METR0-BUS-U07] shows the agents by their name, not the slug that identifies them', async () => {
    document.documentElement.lang = 'en';
    answering(summary);
    const view = within(render(<MetricsComponent agents={[polaris]} project="/loja" />).container);
    const row = await view.findByRole('button', { name: 'Revisora: 30 tokens' });
    expect(within(row).getByText('Revisora').textContent).toBe('Revisora');
    expect(view.queryByRole('button', { name: 'polaris: 30 tokens' })).toBe(null);
  });

  test('[METR0-BUS-U08] asks the server in the zone of this machine, and a bigger page of the history when asked for more', async () => {
    document.documentElement.lang = 'en';
    const asked = answering(summary);
    const view = within(render(<MetricsComponent project="/loja" />).container);
    fireEvent.click(await view.findByRole('button', { name: 'Show more executions' }));
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    await view.findByText('50%');
    expect(asked).toStrictEqual([
      { project: '/loja', timeZone, limit: 15 },
      { project: '/loja', timeZone, limit: 30 },
    ]);
  });
});
