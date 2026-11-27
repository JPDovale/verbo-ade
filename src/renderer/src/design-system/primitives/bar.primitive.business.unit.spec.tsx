import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Bar } from './bar.primitive';

const BASE = 'flex shrink-0 items-center bg-chrome';

describe('Bar', () => {
  test('[BAR-BUS-U01] horizontal, is the title bar: a short borderless row that drags the window', () => {
    const { container } = render(
      <Bar orientation="horizontal">
        <span>Imago</span>
      </Bar>,
    );
    expect(container.innerHTML).toBe(
      `<div class="${BASE} drag-region h-9 flex-row px-3"><span>Imago</span></div>`,
    );
  });

  test('[BAR-BUS-U02] vertical, is the activity bar: a narrow column straight on the window background', () => {
    const { container } = render(
      <Bar orientation="vertical">
        <span>um</span>
        <span>dois</span>
      </Bar>,
    );
    expect(container.innerHTML).toBe(
      `<div class="${BASE} w-12 flex-col gap-1 pb-2"><span>um</span><span>dois</span></div>`,
    );
  });
});
