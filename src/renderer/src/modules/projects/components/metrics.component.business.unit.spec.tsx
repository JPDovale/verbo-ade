import { fireEvent, render, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { MetricsReport } from '../../../../../shared/schemas/metrics.schema';
import { MetricsComponent } from './metrics.component';

const at = '2026-11-29T12:00:00Z';
const pull = 'https://github.com/ana/loja/pull/7';
const other = 'https://github.com/ana/loja/pull/8';
type Task = MetricsReport['tasks'][number];
const first: Task['executions'][number] = {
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
      provider: 'codex',
      model: 'gpt-6.2-sol',
      effort: 'high',
      startedAt: at,
      finishedAt: at,
      durationMs: 60_000,
      status: 'succeeded',
      turns: 1,
      measuredTurns: 1,
      tokens: { input: { total: 12, cacheRead: 4, cacheWrite: null }, output: 3 },
      evals: [],
    },
  ],
  pullRequests: [{ url: pull, callId: 1, openedByAgent: true, verdict: 'accepted', events: [] }],
};
const second = {
  ...first,
  executionId: 'b'.repeat(32),
  startedAt: '2026-11-27T12:00:00Z',
  verdict: 'fixed' as const,
  elapsedMs: 120_000,
  pullRequests: [
    {
      url: other,
      callId: 1,
      openedByAgent: true,
      humanInteractionsBeforeOpen: { messages: 2, answers: 1 },
      verdict: 'fixed' as const,
      events: [],
    },
  ],
};
const taskOf = (run: Task['executions'][number]): Task => ({
  taskId: run.executionId,
  mode: run.mode ?? 'flow',
  startedAt: run.startedAt,
  finishedAt: run.finishedAt,
  elapsedMs: run.elapsedMs,
  verdict: run.verdict,
  executions: [run],
  pullRequests: run.pullRequests,
});
const report: MetricsReport = {
  summary: { accepted: 1, fixed: 1 },
  tasks: [taskOf(first), taskOf(second)],
};

/** Um evento do PR 8 (fechado, reaberto e fechado de novo, sem merge). */
const eventOf = (kind: 'closed' | 'reopened', day: string) => ({
  version: 1 as const,
  pullRequest: other,
  at: `2026-11-${day}T12:00:00Z`,
  kind,
  evidence: other,
});

/**
 * O primeiro PR, mergeado no dia seguinte ao começo da tarefa (o GitHub o fecha junto); o segundo,
 * fechado sem merge, reaberto e fechado de novo nesta semana.
 */
const merged: MetricsReport = {
  ...report,
  tasks: [
    {
      ...taskOf(first),
      pullRequests: [
        {
          url: pull,
          openedByAgent: true,
          verdict: 'accepted',
          events: [
            {
              version: 1,
              pullRequest: pull,
              at: '2026-11-30T12:00:00Z',
              kind: 'merged',
              evidence: pull,
            },
            {
              version: 1,
              pullRequest: pull,
              at: '2026-11-30T12:00:01Z',
              kind: 'closed',
              evidence: pull,
            },
          ],
        },
      ],
    },
    {
      ...taskOf(second),
      pullRequests: [
        {
          url: other,
          openedByAgent: true,
          verdict: 'closed',
          events: [eventOf('closed', '23'), eventOf('reopened', '24'), eventOf('closed', '30')],
        },
      ],
    },
  ],
};
const polaris: Agent = {
  slug: 'polaris',
  name: 'Revisora',
  description: '',
  codename: 'Polaris',
  runtime: {
    provider: 'codex',
    model: 'gpt-6.2-sol',
    reasoningEffort: 'high',
    approvalPolicy: 'on-request',
    sandbox: 'workspace-write',
  },
  systemPrompt: '',
};

describe('MetricsComponent', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test('[METR0-BUS-U01] leads with the outcomes around the task count, acceptance and the median duration, and keeps the PR one click away', async () => {
    document.documentElement.lang = 'en';
    window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok(report)));
    const view = within(render(<MetricsComponent project="/loja" />).container);
    expect((await view.findByText('50%')).textContent).toBe('50%');
    expect(view.getByText('1 min 30 s').textContent).toBe('1 min 30 s');
    const outcomes = view.getByRole('figure', { name: 'Accepted 1, Fixed after merge 1' });
    expect(within(outcomes).getByText('2').textContent).toBe('2');
    expect(view.getByText('Median duration').textContent).toBe('Median duration');
    const [details] = view.getAllByRole('button', { name: /^polaris · .* · Accepted$/ });
    fireEvent.click(details ?? document.body);
    expect(
      view
        .getAllByRole('link', { name: 'Open pull request #7 on GitHub' })
        .at(-1)
        ?.getAttribute('href'),
    ).toBe(pull);
  });

  test('[METR0-BUS-U02] lays the tasks of the last year out in a calendar, each day with its numbers on hover', async () => {
    document.documentElement.lang = 'en';
    window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok(report)));
    const view = within(render(<MetricsComponent project="/loja" />).container);
    const calendar = await view.findByRole('figure', { name: 'Tasks per day' });
    expect(within(calendar).getAllByRole('button').length).toBe(52 * 7 + 3);
    expect(within(calendar).getByText('Nov 2025').textContent).toBe('Nov 2025');
    const day = within(calendar).getByRole('button', { name: '11/27: 1 task' });
    fireEvent.focus(day);
    const tip = within(view.getByRole('tooltip'));
    expect(tip.getByText('Fixed after merge', { selector: 'span' }).textContent).toBe(
      'Fixed after merge',
    );
  });

  test('[METR0-BUS-U03] puts each agent’s tokens on one scale, name, bar and total in a row, with the details on hover', async () => {
    document.documentElement.lang = 'en';
    window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok(report)));
    const view = within(render(<MetricsComponent project="/loja" />).container);
    const row = await view.findByRole('button', { name: 'polaris: 30 tokens' });
    expect(within(row).getByText('30').textContent).toBe('30');
    fireEvent.focus(row);
    const card = within(view.getByRole('tooltip'));
    expect(card.getByText('24').textContent).toBe('24');
    expect(card.getByText('6').textContent).toBe('6');
    expect(card.getByText('2 calls · 0 failures').textContent).toBe('2 calls · 0 failures');
    expect(card.getByText('2 of 2 turns metered').textContent).toBe('2 of 2 turns metered');
  });

  test('[METR0-BUS-U04] without tasks, says there is nothing recorded yet', async () => {
    document.documentElement.lang = 'pt';
    window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok({ summary: {}, tasks: [] })));
    const view = within(render(<MetricsComponent project="/loja" />).container);
    const empty = 'Este projeto ainda não tem tarefas concluídas registradas.';
    expect((await view.findByText(empty)).textContent).toBe(empty);
  });

  test('[METR0-BUS-U05] draws the messages and the answers behind each PR an agent opened as lines, one point per PR', async () => {
    document.documentElement.lang = 'en';
    window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok(report)));
    const view = within(render(<MetricsComponent project="/loja" />).container);
    const chart = await view.findByRole('figure', { name: 'Human interactions per PR' });
    const [point] = within(chart).getAllByRole('button');
    expect(point?.getAttribute('aria-label')).toBe('#8: 3');
    expect(chart.querySelectorAll('polyline').length).toBe(2);
    expect(view.queryByRole('button', { name: 'Reload metrics' })).toBe(null);
  });

  test('[METR0-BUS-U06] draws the PRs the agents opened against the merged and the closed unmerged ones, one point per week of the last twelve', async () => {
    document.documentElement.lang = 'en';
    window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok(merged)));
    const view = within(render(<MetricsComponent project="/loja" />).container);
    const chart = await view.findByRole('figure', {
      name: 'PRs opened, merged and closed per week',
    });
    const weeks = within(chart).getAllByRole('button');
    expect(weeks).toHaveLength(12);
    expect(weeks.at(-1)?.getAttribute('aria-label')).toBe(
      'Week of 11/29: Opened 1, Merged 1, Closed unmerged 1',
    );
    expect(weeks.at(-2)?.getAttribute('aria-label')).toBe(
      'Week of 11/22: Opened 1, Merged 0, Closed unmerged 0',
    );
    expect(chart.querySelectorAll('polyline').length).toBe(3);
  });

  test('[METR0-BUS-U07] shows the agents by their name, not the slug that identifies them', async () => {
    document.documentElement.lang = 'en';
    window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok(report)));
    const view = within(render(<MetricsComponent agents={[polaris]} project="/loja" />).container);
    const row = await view.findByRole('button', { name: 'Revisora: 30 tokens' });
    expect(within(row).getByText('Revisora').textContent).toBe('Revisora');
    expect(view.queryByRole('button', { name: 'polaris: 30 tokens' })).toBe(null);
  });

  test('[METR0-BUS-U08] leaves the PRs of iteration tasks out of the human interactions of the flows', async () => {
    document.documentElement.lang = 'en';
    const iterated: MetricsReport = {
      ...report,
      tasks: [taskOf(first), { ...taskOf(second), mode: 'iteration' }],
    };
    window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok(iterated)));
    const view = within(render(<MetricsComponent project="/loja" />).container);
    const empty = 'No PR opened by an agent with measured interactions yet.';
    expect((await view.findByText(empty)).textContent).toBe(empty);
    expect(view.queryByRole('figure', { name: 'Human interactions per PR' })).toBe(null);
  });
});
