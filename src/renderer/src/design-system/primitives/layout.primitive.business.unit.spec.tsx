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

  test('[LAYOUT-BUS-U03] stage, holds the floating frames side by side beside the activity bar', () => {
    const { container } = render(
      <Layout variant="stage">
        <span>seção</span>
      </Layout>,
    );
    expect(container.innerHTML).toBe(
      '<div class="flex mr-2 mb-2 min-w-0 flex-1 flex-row"><span>seção</span></div>',
    );
  });

  test('[LAYOUT-BUS-U04] stage, leaves the spacing to the margins of its frames and the splitters', () => {
    const { container } = render(
      <Layout variant="stage">
        <span>barra</span>
        <span>janela</span>
      </Layout>,
    );
    expect(container.firstElementChild?.children).toHaveLength(2);
  });
});
