import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Surface } from './surface.primitive';

describe('Surface', () => {
  test('[SURFAC-BUS-U01] a block on the surface colour, with room around what it holds', () => {
    const { container } = render(
      <Surface>
        <p>texto</p>
      </Surface>,
    );
    expect(container.innerHTML).toBe(
      '<div class="flex min-w-0 flex-col rounded-xl bg-surface px-5 py-4"><p>texto</p></div>',
    );
  });
});
