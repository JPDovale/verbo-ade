import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Bar } from './bar.primitive';

describe('Bar', () => {
  test('[BAR-BUS-U01] horizontal, is the title bar: a short row that drags the window', () => {
    const { container } = render(
      <Bar orientation="horizontal">
        <span>Imago</span>
      </Bar>,
    );
    expect(container.innerHTML).toBe(
      '<div class="flex shrink-0 items-center gap-1 border-border bg-surface drag-region h-9 flex-row border-b pl-3"><span>Imago</span></div>',
    );
  });

  test('[BAR-BUS-U02] vertical, is the activity bar: a narrow column with a border on the right', () => {
    const { container } = render(
      <Bar orientation="vertical">
        <span>um</span>
        <span>dois</span>
      </Bar>,
    );
    expect(container.innerHTML).toBe(
      '<div class="flex shrink-0 items-center gap-1 border-border bg-surface w-14 flex-col border-r py-2"><span>um</span><span>dois</span></div>',
    );
  });
});
