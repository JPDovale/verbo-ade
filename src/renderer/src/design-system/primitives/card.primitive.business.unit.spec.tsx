import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Card } from './card.primitive';

describe('Card', () => {
  test('[CARD-BUS-U01] is a section raised from the background by its colour, with no border, its rows split by a line', () => {
    const { container } = render(
      <Card>
        <span>Claude</span>
        <span>conta</span>
      </Card>,
    );
    expect(container.innerHTML).toBe(
      '<section class="flex w-full flex-col divide-y divide-line rounded-xl bg-surface"><span>Claude</span><span>conta</span></section>',
    );
  });
});
