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
      '25,50 75,12',
      '25,88 75,69',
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

  test('[LINES-BUS-U03] hovering a point shows a thin guide on its vertical, never a lit column', () => {
    const { container } = render(
      <Lines
        label="Interações"
        points={[{ key: 'a', label: '#7: 2', tip: 'sete' }]}
        series={[{ key: 'm', tone: 'info', values: [2] }]}
      />,
    );
    const band = container.querySelector('button');
    expect(band?.className).toBe(
      'relative h-full w-full outline-none before:absolute before:inset-y-0 before:left-1/2 before:w-px before:bg-faint before:opacity-0 before:transition-opacity hover:before:opacity-60 focus-visible:before:opacity-60',
    );
    expect(band?.childElementCount).toBe(0);
  });
});
