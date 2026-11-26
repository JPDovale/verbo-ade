import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Card } from './card.primitive';

describe('Card', () => {
  test('[CARD-BUS-U01] is a bordered section raised from the background, its children in a column', () => {
    const { container } = render(
      <Card>
        <span>Claude</span>
        <span>conta</span>
      </Card>,
    );
    expect(container.innerHTML).toBe(
      '<section class="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4"><span>Claude</span><span>conta</span></section>',
    );
  });
});
