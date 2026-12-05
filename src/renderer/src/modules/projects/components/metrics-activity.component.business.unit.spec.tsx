import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { MetricsSummary } from '../../../../../shared/schemas/metrics.schema';
import { MetricsActivityComponent } from './metrics-activity.component';

const DAY = 86_400_000;
const LAST = Date.parse('2026-12-01T12:00:00Z');

/** Os dias do calendário, do mais velho a hoje: um dia com uma tarefa corrigida, os outros vazios. */
const COUNT = 52 * 7 + 3;
const empty: MetricsSummary['days'] = Array.from({ length: COUNT }, (_, index) => ({
  day: String(index),
  at: LAST - (COUNT - 1 - index) * DAY,
  total: 0,
  level: 0,
  verdicts: [],
}));
const busy = COUNT - 5;
const days = empty.with(busy, {
  day: String(busy),
  at: LAST - 4 * DAY,
  total: 1,
  level: 4,
  verdicts: [{ verdict: 'fixed', count: 1 }],
});

describe('MetricsActivityComponent', () => {
  test('[METR1-BUS-U01] lays the tasks of the last year out in a calendar, each day with its numbers on hover', () => {
    document.documentElement.lang = 'en';
    const view = within(render(<MetricsActivityComponent days={days} />).container);
    const calendar = view.getByRole('figure', { name: 'Tasks per day' });
    expect(within(calendar).getAllByRole('button').length).toBe(52 * 7 + 3);
    expect(within(calendar).getByText('Nov 2025').textContent).toBe('Nov 2025');
    const day = within(calendar).getByRole('button', { name: '11/27: 1 task' });
    fireEvent.focus(day);
    const tip = within(view.getByRole('tooltip'));
    expect(tip.getByText('Fixed after merge', { selector: 'span' }).textContent).toBe(
      'Fixed after merge',
    );
  });
});
