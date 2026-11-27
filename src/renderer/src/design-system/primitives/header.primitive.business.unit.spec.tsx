import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Header } from './header.primitive';

describe('Header', () => {
  test('[HEADER-BUS-U01] is the content header: a row at the height of the sidebar header, over a faint line', () => {
    const { container } = render(
      <Header>
        <span>Vega</span>
      </Header>,
    );
    expect(container.innerHTML).toBe(
      '<header class="flex h-12 shrink-0 items-center gap-3 border-b border-line px-6"><span>Vega</span></header>',
    );
  });
});
