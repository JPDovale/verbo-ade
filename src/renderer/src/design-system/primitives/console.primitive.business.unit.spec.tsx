import { render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Console } from './console.primitive';

describe('Console', () => {
  test('[CONSOL-BUS-U01] a terminal screen with what the source writes, and turns the source off when it leaves', async () => {
    const events: string[] = [];
    const sizes: number[][] = [];
    const connect = (screen: { write: (data: string) => void; reset: () => void }) => {
      events.push('on');
      screen.write('antes');
      screen.reset();
      screen.write('servidor no ar');
      return () => events.push('off');
    };
    const { container, unmount } = render(
      <Console
        connect={connect}
        label="Terminal 1"
        onInput={() => {}}
        onResize={(cols, rows) => sizes.push([cols, rows])}
      />,
    );
    const screen = within(container).getByRole('region', { name: 'Terminal 1' });
    await waitFor(() =>
      expect(screen.querySelector('.xterm-rows')?.firstElementChild?.textContent?.trim()).toBe(
        'servidor no ar',
      ),
    );
    expect(sizes[0]).toStrictEqual([80, 24]);
    unmount();
    expect(events).toStrictEqual(['on', 'off']);
  });
});
