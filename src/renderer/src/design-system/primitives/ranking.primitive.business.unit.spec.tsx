import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Ranking } from './ranking.primitive';

describe('Ranking', () => {
  test('[RANKIN-BUS-U01] puts every bar on the scale of the largest, with the name and the value in their columns', () => {
    const view = within(
      render(
        <Ranking
          label="Tokens por agente"
          rows={[
            {
              key: 'a',
              name: 'rigel',
              value: '40',
              label: 'rigel: 40 tokens',
              parts: [{ value: 40, tone: 'info' }],
              tip: 'rigel',
            },
            {
              key: 'b',
              name: 'vega',
              value: '10',
              label: 'vega: 10 tokens',
              parts: [{ value: 10, tone: 'info' }],
              tip: 'vega em detalhe',
            },
          ]}
        />,
      ).container,
    );
    const row = view.getByRole('button', { name: 'vega: 10 tokens' });
    expect([row.firstElementChild?.textContent, row.lastElementChild?.textContent]).toStrictEqual([
      'vega',
      '10',
    ]);
    expect(within(row).getByRole('img').querySelectorAll('rect')[1]?.getAttribute('width')).toBe(
      '250',
    );
    fireEvent.focus(row);
    expect(view.getByRole('tooltip').textContent).toBe('vega em detalhe');
  });
});
