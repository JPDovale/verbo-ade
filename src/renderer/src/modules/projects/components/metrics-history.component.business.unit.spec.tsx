import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { MetricsSummary } from '../../../../../shared/schemas/metrics.schema';
import { MetricsHistoryComponent } from './metrics-history.component';

type Task = MetricsSummary['history']['tasks'][number];
const at = '2026-11-29T12:00:00Z';
const task: Task = {
  taskId: 'a'.repeat(32),
  agent: 'polaris',
  calls: 1,
  mode: 'flow',
  startedAt: at,
  finishedAt: at,
  elapsedMs: 60_000,
  verdict: 'no-pr',
  executions: [
    {
      version: 1,
      executionId: 'a'.repeat(32),
      startedAt: at,
      finishedAt: at,
      elapsedMs: 60_000,
      verdict: 'no-pr',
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
          tokens: null,
          evals: [],
          failedRounds: 0,
        },
      ],
      pullRequests: [],
    },
  ],
  pullRequests: [],
};

describe('MetricsHistoryComponent', () => {
  test('[METR3-BUS-U01] lists the page of tasks and asks for more while the history has more', () => {
    document.documentElement.lang = 'en';
    const asked: string[] = [];
    const view = within(
      render(
        <MetricsHistoryComponent
          history={{ total: 16, longest: 60_000, tasks: [task] }}
          onMore={() => asked.push('more')}
        />,
      ).container,
    );
    expect(view.getAllByRole('button', { name: /^polaris · / }).length).toBe(1);
    fireEvent.click(view.getByRole('button', { name: 'Show more executions' }));
    expect(asked).toStrictEqual(['more']);
  });

  test('[METR3-BUS-U02] the whole history shown, no more to ask', () => {
    document.documentElement.lang = 'en';
    const view = within(
      render(
        <MetricsHistoryComponent
          history={{ total: 1, longest: 60_000, tasks: [task] }}
          onMore={() => {}}
        />,
      ).container,
    );
    expect(view.queryByRole('button', { name: 'Show more executions' })).toBe(null);
  });
});
