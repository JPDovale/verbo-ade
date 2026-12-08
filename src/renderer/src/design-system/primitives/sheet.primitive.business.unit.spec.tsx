import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Sheet } from './sheet.primitive';

describe('Sheet', () => {
  test('[SHEET-BUS-U01] the content of a whole-height window: a column that fills it, scrolling only up and down', () => {
    const { container, unmount } = render(
      <Sheet>
        <p>topo</p>
        <p>saída</p>
      </Sheet>,
    );
    const sheet = container.firstElementChild;
    expect(sheet?.className).toContain('flex-col');
    expect(sheet?.className).toContain('flex-1');
    expect(sheet?.className).toContain('overflow-y-auto');
    expect(sheet?.className).toContain('overflow-x-hidden');
    expect(sheet?.textContent).toBe('toposaída');
    unmount();
  });
});
