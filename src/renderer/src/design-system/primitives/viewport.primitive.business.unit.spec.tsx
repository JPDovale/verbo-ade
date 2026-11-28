import { render, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Viewport } from './viewport.primitive';

describe('Viewport', () => {
  test('[VIEWPO-BUS-U01] takes the space left, with what it shows in the middle', () => {
    const { container } = render(
      <Viewport onBounds={() => {}}>
        <p>Nenhuma aba</p>
      </Viewport>,
    );
    expect(container.innerHTML).toBe(
      '<div class="relative flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center bg-chrome p-6"><p>Nenhuma aba</p></div>',
    );
  });

  test('[VIEWPO-BUS-U02] tells where it is only when that changes (without size, null), and null when it goes away', async () => {
    const told: unknown[] = [];
    const { unmount } = render(<Viewport onBounds={(bounds) => told.push(bounds)} />);
    await waitFor(() => expect(told.length).toBe(1));
    expect(told).toStrictEqual([null]);
    unmount();
    expect(told).toStrictEqual([null, null]);
  });
});
