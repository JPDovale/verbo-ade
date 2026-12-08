import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Surface } from './surface.primitive';

describe('Surface', () => {
  test('[SURFAC-BUS-U01] a panel on the surface colour, what it holds stacked with room around', () => {
    const { container } = render(
      <Surface>
        <p>texto</p>
      </Surface>,
    );
    expect(container.innerHTML).toBe(
      '<div class="flex min-w-0 flex-col gap-3 rounded-xl bg-surface p-3.5"><p>texto</p></div>',
    );
  });
});
