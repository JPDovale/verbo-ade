import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Frame } from './frame.primitive';

describe('Frame', () => {
  test('[FRAME-BUS-U01] in the bar, a line with a thin border around what it holds', () => {
    const { container } = render(<Frame>dentro</Frame>);
    expect(container.innerHTML).toBe(
      '<div class="flex h-7 shrink-0 items-center rounded-lg border border-line">dentro</div>',
    );
  });

  test('[FRAME-BUS-U02] the one in focus stands out, in the bar and in a panel', () => {
    const bar = render(<Frame focused>a</Frame>).container.firstElementChild;
    const panel = render(
      <Frame focused layout="panel">
        b
      </Frame>,
    ).container.firstElementChild;
    expect(bar?.className).toBe(
      'flex h-7 shrink-0 items-center rounded-lg border border-line-strong bg-line',
    );
    expect(panel?.className).toBe(
      'flex flex-col gap-3 rounded-lg border p-2 border-line-strong bg-line',
    );
  });
});
