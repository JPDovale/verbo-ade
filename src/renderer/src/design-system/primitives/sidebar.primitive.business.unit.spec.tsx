import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Sidebar } from './sidebar.primitive';

describe('Sidebar', () => {
  test('[SIDEBR-BUS-U01] is a navigation named by the label, a column on the left of the content, split by a faint line', () => {
    const { container } = render(
      <Sidebar label="Configurações">
        <span>um</span>
        <span>dois</span>
      </Sidebar>,
    );
    expect(container.innerHTML).toBe(
      '<nav aria-label="Configurações" class="flex w-52 shrink-0 flex-col gap-0.5 border-r border-line p-3"><span>um</span><span>dois</span></nav>',
    );
  });

  test('[SIDEBR-BUS-U02] a title sits faint at the top, with its action beside it', () => {
    const { container } = render(
      <Sidebar action={<button type="button">+</button>} label="Agentes" title="Agentes">
        <span>um</span>
      </Sidebar>,
    );
    expect(container.querySelector('nav')?.innerHTML).toBe(
      '<div class="mb-1 flex h-8 items-center justify-between pl-2"><span class="text-xs font-medium text-muted">Agentes</span><button type="button">+</button></div><span>um</span>',
    );
  });
});
