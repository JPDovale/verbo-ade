import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Sidebar } from './sidebar.primitive';

describe('Sidebar', () => {
  test('[SIDEBR-BUS-U01] is a navigation named by the label, a column on the left of the content', () => {
    const { container } = render(
      <Sidebar label="Configurações">
        <span>um</span>
        <span>dois</span>
      </Sidebar>,
    );
    expect(container.innerHTML).toBe(
      '<nav aria-label="Configurações" class="flex w-52 shrink-0 flex-col gap-0.5 border-r border-line bg-chrome p-2"><span>um</span><span>dois</span></nav>',
    );
  });
});
