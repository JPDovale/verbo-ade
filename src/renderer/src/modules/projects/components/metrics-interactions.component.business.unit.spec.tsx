import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { MetricsSummary } from '../../../../../shared/schemas/metrics.schema';
import { MetricsInteractionsComponent } from './metrics-interactions.component';

const measured: MetricsSummary['interactions'] = {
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
};
const names = (agent: string | null, task: string): string => agent ?? task.slice(0, 8);

describe('MetricsInteractionsComponent', () => {
  test('[METR4-BUS-U01] draws the messages and the answers behind each PR an agent opened as lines, one point per PR', () => {
    document.documentElement.lang = 'en';
    const view = within(
      render(<MetricsInteractionsComponent interactions={measured} names={names} />).container,
    );
    const chart = view.getByRole('figure', { name: 'Human interactions per PR' });
    const [point] = within(chart).getAllByRole('button');
    expect(point?.getAttribute('aria-label')).toBe('#8: 3');
    expect(chart.querySelectorAll('polyline').length).toBe(2);
    fireEvent.focus(point ?? document.body);
    expect(view.getByRole('tooltip').textContent).toBe(
      '#8 · polarisMessagesMessages2AnswersAnswers1Fixed after merge',
    );
  });

  test('[METR4-BUS-U02] PRs opened without the measurement say there is none yet; no PR opened, nothing', () => {
    document.documentElement.lang = 'en';
    const view = within(
      render(
        <MetricsInteractionsComponent
          interactions={{ opened: 1, top: 0, pulls: [] }}
          names={names}
        />,
      ).container,
    );
    const empty = 'No PR opened by an agent with measured interactions yet.';
    expect(view.getByText(empty).textContent).toBe(empty);
    expect(view.queryByRole('figure', { name: 'Human interactions per PR' })).toBe(null);
    const none = render(
      <MetricsInteractionsComponent
        interactions={{ opened: 0, top: 0, pulls: [] }}
        names={names}
      />,
    );
    expect(none.container.innerHTML).toBe('');
  });
});
