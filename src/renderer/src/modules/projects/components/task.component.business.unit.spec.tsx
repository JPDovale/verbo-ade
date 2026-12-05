import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { MetricsSummary } from '../../../../../shared/schemas/metrics.schema';
import { TaskComponent } from './task.component';

const pull = 'https://github.com/ana/loja/pull/7';
type Task = MetricsSummary['history']['tasks'][number];
const call: Task['executions'][number]['calls'][number] = {
  id: 1,
  parentId: null,
  agent: 'polaris',
  provider: 'codex',
  model: 'gpt-6.2-sol',
  effort: 'high',
  startedAt: '2026-11-29T12:00:00Z',
  finishedAt: '2026-11-29T12:02:00Z',
  durationMs: 120_000,
  status: 'succeeded',
  turns: 2,
  measuredTurns: 2,
  tokens: { input: { total: 1200, cacheRead: 400, cacheWrite: null }, output: 300 },
  evals: [],
  failedRounds: 0,
};
const run: Task['executions'][number] = {
  version: 1,
  executionId: 'a'.repeat(32),
  startedAt: '2026-11-29T12:00:00Z',
  finishedAt: '2026-11-29T12:02:00Z',
  elapsedMs: 120_000,
  verdict: 'reverted',
  calls: [
    call,
    {
      ...call,
      id: 2,
      parentId: 1,
      agent: 'vega',
      startedAt: '2026-11-29T12:01:00Z',
      durationMs: 30_000,
      status: 'failed',
      tokens: null,
      evals: [{ passed: 3, failed: 1 }],
      failedRounds: 1,
    },
  ],
  pullRequests: [
    {
      url: pull,
      callId: 1,
      openedByAgent: true,
      verdict: 'reverted',
      events: [
        {
          version: 1,
          pullRequest: pull,
          at: '2026-11-30T12:00:00Z',
          kind: 'reverted',
          evidence: 'https://github.com/ana/loja/pull/9',
        },
      ],
    },
  ],
};

const task: Task = {
  taskId: run.executionId,
  agent: 'polaris',
  calls: 2,
  mode: 'flow',
  startedAt: run.startedAt,
  finishedAt: run.finishedAt,
  elapsedMs: 120_000,
  verdict: 'reverted',
  executions: [run],
  pullRequests: run.pullRequests,
};

describe('TaskComponent', () => {
  test('[TASK0-BUS-U01] closed, one line with the outcome, the agent, the duration and the PR icon', () => {
    document.documentElement.lang = 'en';
    const view = within(render(<TaskComponent longest={240_000} task={task} />).container);
    const line = view.getByRole('button', { name: /^polaris · .* · Reverted$/ });
    expect(line.getAttribute('aria-expanded')).toBe('false');
    expect(view.getByRole('img', { name: '2 min 0 s' }).getAttribute('class')).toBe(
      'shrink-0 overflow-hidden rounded-full h-1 w-16',
    );
    expect(view.getByRole('link', { name: 'Open pull request #7' }).textContent).toBe('');
  });

  test('[TASK0-BUS-U05] a task that only iterated with the person says so next to the agent', () => {
    document.documentElement.lang = 'pt';
    const iterated = { ...task, mode: 'iteration' as const };
    const view = within(render(<TaskComponent longest={240_000} task={iterated} />).container);
    const line = view.getByRole('button', { name: /^polaris · iteração · .* · Revertido$/ });
    expect(within(line).getByText('iteração').textContent).toBe('iteração');
  });

  test('[TASK0-BUS-U02] open, the calls on a timeline with their details, the PR and the revert evidence', () => {
    document.documentElement.lang = 'en';
    const view = within(render(<TaskComponent longest={120_000} task={task} />).container);
    fireEvent.click(view.getByRole('button', { name: /^polaris/ }));
    expect(view.getByText('Reverted · 1 execution · 2 calls').textContent).toBe(
      'Reverted · 1 execution · 2 calls',
    );
    const delegate = view.getByRole('img', { name: 'polaris → vega · 30 s' });
    const rects = [...delegate.querySelectorAll('rect')].map((rect) => rect.getAttribute('class'));
    expect(rects).toStrictEqual(['fill-line', 'fill-none', 'fill-danger']);
    expect(view.getByRole('link', { name: 'Reverted' }).getAttribute('href')).toBe(
      'https://github.com/ana/loja/pull/9',
    );
    expect(view.getByText('ana/loja').textContent).toBe('ana/loja');
  });

  test('[TASK0-BUS-U03] hovering a call shows where it ran, how long it took and what it spent', () => {
    document.documentElement.lang = 'en';
    const view = within(render(<TaskComponent longest={120_000} task={task} />).container);
    fireEvent.click(view.getByRole('button', { name: /^polaris/ }));
    const row = view.getByRole('img', { name: 'polaris · 2 min 0 s' }).parentElement?.parentElement;
    fireEvent.focus(row ?? document.body);
    const card = within(view.getByRole('tooltip'));
    expect(card.getByText('codex · gpt-6.2-sol · high').textContent).toBe(
      'codex · gpt-6.2-sol · high',
    );
    expect(card.getByText('1,200').textContent).toBe('1,200');
    expect(card.getByText('Succeeded').textContent).toBe('Succeeded');
    expect(card.getByText('2 of 2 turns metered').textContent).toBe('2 of 2 turns metered');
  });

  test('[TASK0-BUS-U04] a task with more than one execution shows each one with its own timeline', () => {
    document.documentElement.lang = 'en';
    const again = {
      ...run,
      executionId: 'b'.repeat(32),
      previousExecutionId: run.executionId,
      startedAt: '2026-11-29T13:00:00Z',
      elapsedMs: 30_000,
      calls: [{ ...call, startedAt: '2026-11-29T13:00:00Z', durationMs: 30_000 }],
      pullRequests: [],
    };
    const both = { ...task, elapsedMs: 150_000, calls: 3, executions: [run, again] };
    const view = within(render(<TaskComponent longest={150_000} task={both} />).container);
    fireEvent.click(view.getByRole('button', { name: /^polaris/ }));
    expect(view.getByText('Reverted · 2 executions · 3 calls').textContent).toBe(
      'Reverted · 2 executions · 3 calls',
    );
    expect(view.getByText(/^Execution 2 · /).textContent?.endsWith(' · 30 s')).toBe(true);
    expect(view.getByRole('img', { name: '2 min 30 s' }).tagName).toBe('svg');
  });
});
