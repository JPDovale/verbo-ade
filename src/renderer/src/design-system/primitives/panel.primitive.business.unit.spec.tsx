import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Panel } from './panel.primitive';

describe('Panel', () => {
  test('[PANEL-BUS-U01] is the main area, scrolling on its own, with the content in a reading column', () => {
    const { container } = render(
      <Panel>
        <span>um</span>
        <span>dois</span>
      </Panel>,
    );
    expect(container.innerHTML).toBe(
      '<main class="min-w-0 flex-1 overflow-y-auto px-10 py-8"><div class="mx-auto flex max-w-3xl flex-col gap-6"><span>um</span><span>dois</span></div></main>',
    );
  });
});
