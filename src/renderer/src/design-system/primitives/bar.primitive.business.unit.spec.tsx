import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Bar } from './bar.primitive';

const BASE = 'flex shrink-0 items-center border-line bg-chrome';

describe('Bar', () => {
  test('[BAR-BUS-U01] horizontal, is the title bar: a short row that drags the window', () => {
    const { container } = render(
      <Bar orientation="horizontal">
        <span>Imago</span>
      </Bar>,
    );
    expect(container.innerHTML).toBe(
      `<div class="${BASE} drag-region h-8 flex-row border-b px-2.5"><span>Imago</span></div>`,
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
      `<div class="${BASE} w-12 flex-col gap-1 border-r py-2"><span>um</span><span>dois</span></div>`,
    );
  });
});
