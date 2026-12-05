import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { MetricsSummary } from '../../../../../shared/schemas/metrics.schema';
import { MetricsAgentsComponent } from './metrics-agents.component';

const usage: MetricsSummary['agents'][number] = {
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
};
const known = new Map([['polaris', 'Revisora']]);

describe('MetricsAgentsComponent', () => {
  test('[METR2-BUS-U01] puts each agent’s tokens on one scale, name, bar and total in a row, with the details on hover', () => {
    document.documentElement.lang = 'en';
    const view = within(
      render(<MetricsAgentsComponent agents={[usage]} names={(slug) => slug} />).container,
    );
    const row = view.getByRole('button', { name: 'polaris: 30 tokens' });
    expect(within(row).getByText('30').textContent).toBe('30');
    fireEvent.focus(row);
    const card = within(view.getByRole('tooltip'));
    expect(card.getByText('24').textContent).toBe('24');
    expect(card.getByText('6').textContent).toBe('6');
    expect(card.getByText('2 calls · 0 failures').textContent).toBe('2 calls · 0 failures');
    expect(card.getByText('2 of 2 turns metered').textContent).toBe('2 of 2 turns metered');
  });

  test('[METR2-BUS-U02] shows the agents by their name, with the runtime when one agent ran on two', () => {
    document.documentElement.lang = 'en';
    const twice = [
      { ...usage, repeated: true },
      { ...usage, id: 'other', runtime: 'harness · small · high', repeated: true, measured: 0 },
    ];
    const view = within(
      render(<MetricsAgentsComponent agents={twice} names={(slug) => known.get(slug) ?? slug} />)
        .container,
    );
    const rows = view.getAllByRole('button', { name: 'Revisora: 30 tokens' });
    expect(rows.map((row) => row.textContent)).toStrictEqual([
      'Revisora · harness · large · highRevisora: 30 tokens30',
      'Revisora · harness · small · highRevisora: 30 tokens–',
    ]);
    expect(view.queryByRole('button', { name: 'polaris: 30 tokens' })).toBe(null);
  });
});
