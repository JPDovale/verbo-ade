import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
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

describe('MetricsComponent', () => {
  test('[METR0-BUS-U01] leads with acceptance, rework and the median duration, and keeps the PR one click away', async () => {
    document.documentElement.lang = 'en';
    window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok(report)));
    const view = within(render(<MetricsComponent project="/loja" />).container);
    expect((await view.findByText('50%')).textContent).toBe('50%');
    expect(view.getByText('1 min 30 s').textContent).toBe('1 min 30 s');
    expect(view.getByText('1 fixed · 0 reverted').textContent).toBe('1 fixed · 0 reverted');
    expect(view.getByRole('img', { name: 'Accepted 1, Fixed after merge 1' }).tagName).toBe('svg');
    const [details] = view.getAllByRole('button', { name: /^polaris · .* · Accepted$/ });
    fireEvent.click(details ?? document.body);
    expect(
      view
        .getAllByRole('link', { name: 'Open pull request #7 on GitHub' })
        .at(-1)
        ?.getAttribute('href'),
    ).toBe(pull);
  });

  test('[METR0-BUS-U02] draws the tasks of the last 14 days and the recent durations as columns with their numbers on hover', async () => {
    document.documentElement.lang = 'en';
    window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok(report)));
    const view = within(render(<MetricsComponent project="/loja" />).container);
    const days = await view.findByRole('figure', { name: 'Tasks per day · last 14 days' });
    expect(within(days).getAllByRole('button').length).toBe(14);
    const durations = view.getByRole('figure', { name: 'Duration of the last 2 tasks' });
    const [older] = within(durations).getAllByRole('button');
    expect(older?.getAttribute('aria-label')).toBe('polaris · 2 min 0 s');
    fireEvent.focus(older ?? document.body);
    const tip = within(view.getByRole('tooltip'));
    expect(tip.getByText('Fixed after merge', { selector: 'span' }).textContent).toBe(
      'Fixed after merge',
    );
  });

  test('[METR0-BUS-U03] puts each agent’s tokens on one scale, with the details on hover', async () => {
    document.documentElement.lang = 'en';
    window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok(report)));
    const view = within(render(<MetricsComponent project="/loja" />).container);
    expect((await view.findByText('2 calls · 0 failures')).textContent).toBe(
      '2 calls · 0 failures',
    );
    const bar = view.getByRole('img', { name: '30 tokens' });
    fireEvent.focus(bar.parentElement?.parentElement ?? document.body);
    const card = within(view.getByRole('tooltip'));
    expect(card.getByText('24').textContent).toBe('24');
    expect(card.getByText('6').textContent).toBe('6');
    expect(card.getByText('2 of 2 turns metered').textContent).toBe('2 of 2 turns metered');
  });

  test('[METR0-BUS-U04] without tasks, says there is nothing recorded yet', async () => {
    document.documentElement.lang = 'pt';
    window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok({ summary: {}, tasks: [] })));
    const view = within(render(<MetricsComponent project="/loja" />).container);
    const empty = 'Este projeto ainda não tem tarefas concluídas registradas.';
    expect((await view.findByText(empty)).textContent).toBe(empty);
  });

  test('[METR0-BUS-U05] shows the human interactions behind each PR an agent opened, with the average', async () => {
    document.documentElement.lang = 'en';
    window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok(report)));
    const view = within(render(<MetricsComponent project="/loja" />).container);
    const chart = await view.findByRole('figure', { name: 'Human interactions per PR' });
    const [column] = within(chart).getAllByRole('button');
    expect(column?.getAttribute('aria-label')).toBe('#8: 3');
    expect(view.getByText(/per PR on average/).textContent).toBe(
      '3 per PR on average · 0 with none · 1 PR opened before the measurement left out',
    );
    expect(view.queryByRole('button', { name: 'Reload metrics' })).toBe(null);
  });
});
