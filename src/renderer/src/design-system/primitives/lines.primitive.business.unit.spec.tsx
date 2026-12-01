import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Lines } from './lines.primitive';

describe('Lines', () => {
  test('[LINES-BUS-U01] draws each series as a line through its values, on one scale, a point in the middle of each band', () => {
    const { container } = render(
      <Lines
        label="Interações por PR"
        points={[
          { key: 'a', label: '#7: 2', tip: 'sete' },
          { key: 'b', label: '#8: 4', tip: 'oito' },
        ]}
        series={[
          { key: 'm', tone: 'info', values: [2, 4] },
          { key: 'r', tone: 'amber', values: [0, 1] },
        ]}
        top="4"
      />,
    );
    const lines = [...container.querySelectorAll('polyline')];
    expect(lines.map((line) => line.getAttribute('points'))).toStrictEqual([
      '25,50 75,6',
      '25,94 75,72',
    ]);
    expect(lines.map((line) => line.parentElement?.getAttribute('class'))).toStrictEqual([
      'fill-none stroke-syntax-property',
      'fill-none stroke-syntax-number',
    ]);
    expect(container.querySelectorAll('path').length).toBe(4);
    expect(within(container).getByText('4').textContent).toBe('4');
  });

  test('[LINES-BUS-U02] each point is named with its numbers and shows its detail when focused', () => {
    const view = within(
      render(
        <Lines
          label="Interações por PR"
          points={[{ key: 'a', label: '#7: 2', tip: 'sete' }]}
          series={[{ key: 'm', tone: 'info', values: [2] }]}
        />,
      ).container,
    );
    fireEvent.focus(view.getByRole('button', { name: '#7: 2' }));
    expect(view.getByRole('tooltip').textContent).toBe('sete');
  });
});
