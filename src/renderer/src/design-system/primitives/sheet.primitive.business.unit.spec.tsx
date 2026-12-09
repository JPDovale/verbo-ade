import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Sheet } from './sheet.primitive';

describe('Sheet', () => {
  test('[SHEET-BUS-U01] the content of a whole-height window: a column that fills it, scrolling only up and down, with the place of the bar reserved', () => {
    const { container, unmount } = render(
      <Sheet>
        <p>topo</p>
        <p>saída</p>
      </Sheet>,
    );
    const sheet = container.firstElementChild;
    expect(sheet?.className).toBe(
      'scrollbar-stable flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto p-6',
    );
    expect(sheet?.textContent).toBe('toposaída');
    unmount();
  });

  test('[SHEET-BUS-U02] narrow, the content is a column in the middle, the width of a form', () => {
    const { container, unmount } = render(
      <Sheet narrow>
        <p>nome</p>
      </Sheet>,
    );
    const column = container.firstElementChild?.firstElementChild;
    expect(column?.className).toBe('flex min-h-0 w-full flex-1 flex-col mx-auto max-w-3xl gap-8');
    expect(column?.textContent).toBe('nome');
    unmount();
  });
});
