import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Levels } from './levels.primitive';

/** As barras, como o desenho as mostra: a cor e quanto está aceso, de baixo para cima. */
function barsOf(container: HTMLElement) {
  return Array.from(container.querySelectorAll('svg')).map((bar) => ({
    tone: bar.children[1]?.getAttribute('class'),
    height: bar.children[1]?.getAttribute('height'),
    y: bar.children[1]?.getAttribute('y'),
  }));
}

describe('Levels', () => {
  test('[LEVELP-BUS-U01] one bar per level, side by side, each in its colour and filled from the bottom up', () => {
    const { container } = render(
      <Levels
        label="CPU 37% · RAM 60%"
        levels={[
          { key: 'cpu', value: 37.4, tone: 'info' },
          { key: 'ram', value: 60, tone: 'violet' },
        ]}
        tip="detalhes"
      />,
    );
    expect(barsOf(container)).toStrictEqual([
      { tone: 'fill-syntax-property', height: '37', y: '63' },
      { tone: 'fill-syntax-keyword', height: '60', y: '40' },
    ]);
    expect(within(container).getByRole('button').getAttribute('aria-label')).toBe(
      'CPU 37% · RAM 60%',
    );
  });

  test('[LEVELP-BUS-U02] a little use still shows; nothing is an empty track; more than 100 is a full bar', () => {
    const { container } = render(
      <Levels
        label="uso"
        levels={[
          { key: 'a', value: 0.4, tone: 'info' },
          { key: 'b', value: 0, tone: 'violet' },
          { key: 'c', value: 179, tone: 'amber' },
        ]}
        tip="detalhes"
      />,
    );
    expect(barsOf(container)).toStrictEqual([
      { tone: 'fill-syntax-property', height: '8', y: '92' },
      { tone: 'fill-syntax-keyword', height: '0', y: '100' },
      { tone: 'fill-syntax-number', height: '100', y: '0' },
    ]);
  });

  test('[LEVELP-BUS-U03] the focus shows the tip with the numbers', () => {
    const { container } = render(
      <Levels label="uso" levels={[{ key: 'a', value: 10, tone: 'info' }]} tip="CPU 10%" />,
    );
    fireEvent.focus(within(container).getByRole('button'));
    expect(within(container).getByRole('tooltip').textContent).toBe('CPU 10%');
  });
});
