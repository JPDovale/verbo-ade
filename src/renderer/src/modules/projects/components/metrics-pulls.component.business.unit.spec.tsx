import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { MetricsSummary } from '../../../../../shared/schemas/metrics.schema';
import { MetricsPullsComponent } from './metrics-pulls.component';

const WEEK = 7 * 86_400_000;
const THIS = Date.parse('2026-11-29T12:00:00Z');

/** As últimas doze semanas: um PR aberto na passada; nesta, um aberto, um mergeado e um fechado. */
const points = Array.from({ length: 12 }, (_, index) => ({
  at: THIS - (11 - index) * WEEK,
  opened: 0,
  merged: 0,
  closed: 0,
}));
const weeks: MetricsSummary['weeks'] = {
  top: 1,
  points: [
    ...points.slice(0, 10),
    { at: THIS - WEEK, opened: 1, merged: 0, closed: 0 },
    { at: THIS, opened: 1, merged: 1, closed: 1 },
  ],
};

describe('MetricsPullsComponent', () => {
  test('[METR5-BUS-U01] draws the PRs the agents opened against the merged and the closed unmerged ones, one point per week', () => {
    document.documentElement.lang = 'en';
    const view = within(render(<MetricsPullsComponent weeks={weeks} />).container);
    const chart = view.getByRole('figure', { name: 'PRs opened, merged and closed per week' });
    const shown = within(chart).getAllByRole('button');
    expect(shown).toHaveLength(12);
    expect(shown.at(-1)?.getAttribute('aria-label')).toBe(
      'Week of 11/29: Opened 1, Merged 1, Closed unmerged 1',
    );
    expect(shown.at(-2)?.getAttribute('aria-label')).toBe(
      'Week of 11/22: Opened 1, Merged 0, Closed unmerged 0',
    );
    expect(chart.querySelectorAll('polyline').length).toBe(3);
  });

  test('[METR5-BUS-U02] without any PR in the weeks, nothing', () => {
    const { container } = render(<MetricsPullsComponent weeks={{ top: 0, points }} />);
    expect(container.innerHTML).toBe('');
  });
});
