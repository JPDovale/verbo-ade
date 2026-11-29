import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Dots } from './dots.primitive';

describe('Dots', () => {
  test('[DOTS-BUS-U01] one dot per item, the current one marked, and pressing another goes to it', () => {
    const chosen: number[] = [];
    const { container } = render(
      <Dots
        count={3}
        current={1}
        label={(index) => `item ${String(index + 1)}`}
        onChoose={(index) => chosen.push(index)}
      />,
    );
    const dots = within(container).getAllByRole('button');
    expect(dots.map((dot) => dot.getAttribute('aria-label'))).toStrictEqual([
      'item 1',
      'item 2',
      'item 3',
    ]);
    expect(dots.map((dot) => dot.getAttribute('aria-current'))).toStrictEqual([null, 'true', null]);
    fireEvent.click(within(container).getByRole('button', { name: 'item 3' }));
    expect(chosen).toStrictEqual([2]);
  });
});
