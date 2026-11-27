import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Layout } from './layout.primitive';

describe('Layout', () => {
  test('[LAYOUT-BUS-U01] window, fills the screen in a column', () => {
    const { container } = render(
      <Layout variant="window">
        <span>barra</span>
        <span>resto</span>
      </Layout>,
    );
    expect(container.innerHTML).toBe(
      '<div class="flex h-screen flex-col"><span>barra</span><span>resto</span></div>',
    );
  });

  test('[LAYOUT-BUS-U02] workspace, takes the rest of the window in a row', () => {
    const { container } = render(
      <Layout variant="workspace">
        <span>atividades</span>
      </Layout>,
    );
    expect(container.innerHTML).toBe(
      '<div class="flex min-h-0 flex-1 flex-row"><span>atividades</span></div>',
    );
  });

  test('[LAYOUT-BUS-U03] frame, is the rounded block with a faint border that takes the rest beside the activity bar', () => {
    const { container } = render(
      <Layout variant="frame">
        <span>seção</span>
      </Layout>,
    );
    expect(container.innerHTML).toBe(
      '<div class="flex mr-2 mb-2 min-w-0 flex-1 flex-row overflow-hidden rounded-xl border border-line bg-canvas"><span>seção</span></div>',
    );
  });
});
