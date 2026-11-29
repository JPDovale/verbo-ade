import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Split } from './split.primitive';

describe('Split', () => {
  test('[SPLIT-BUS-U01] lays the content and the aside side by side; without one, only the content', () => {
    const { container, rerender } = render(
      <Split aside={<aside>lado</aside>}>
        <main>meio</main>
      </Split>,
    );
    expect(container.firstElementChild?.className).toBe('relative flex min-h-0 min-w-0 flex-1');
    expect(container.firstElementChild?.innerHTML).toBe('<main>meio</main><aside>lado</aside>');
    rerender(
      <Split>
        <main>meio</main>
      </Split>,
    );
    expect(container.firstElementChild?.innerHTML).toBe('<main>meio</main>');
  });
});
