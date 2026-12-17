import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Bar } from './bar.primitive';

const BASE = 'flex shrink-0 items-center';

describe('Bar', () => {
  test('[BAR-BUS-U01] horizontal, is the title bar: a short borderless row that drags the window', () => {
    const { container } = render(
      <Bar orientation="horizontal">
        <span>Verbo ADE</span>
      </Bar>,
    );
    expect(container.innerHTML).toBe(
      `<div class="${BASE} drag-region h-9 flex-row px-3"><span>Verbo ADE</span></div>`,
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
      `<div class="${BASE} w-12 flex-col gap-1 pb-3"><span>um</span><span>dois</span></div>`,
    );
  });

  test('[BAR-BUS-U03] status, is the bar at the foot of the window: as tall as the title bar, with the same room on the sides and between its items', () => {
    const { container } = render(
      <Bar orientation="status">
        <span>forja</span>
        <span>Casa</span>
      </Bar>,
    );
    expect(container.innerHTML).toBe(
      `<div class="${BASE} h-9 flex-row gap-2 px-3"><span>forja</span><span>Casa</span></div>`,
    );
  });
});
