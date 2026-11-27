import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { NavSection } from './nav-section.primitive';

describe('NavSection', () => {
  test('[NAVSEC-BUS-U01] is a section of the sidebar: the title with its action, then the items, a faint line below', () => {
    const { container } = render(
      <NavSection action={<button type="button">+</button>} title="Agentes">
        <span>Vega</span>
      </NavSection>,
    );
    expect(container.innerHTML).toBe(
      '<section class="flex flex-col gap-1 border-b border-line p-2 last:border-b-0">' +
        '<div class="flex h-9 items-center justify-between pr-1 pl-2.5"><span class="text-xs font-semibold text-muted">Agentes</span><button type="button">+</button></div>' +
        '<span>Vega</span></section>',
    );
  });

  test('[NAVSEC-BUS-U02] without an action, shows only the title over the items', () => {
    const { container } = render(
      <NavSection title="Configurações">
        <span>Conexões</span>
      </NavSection>,
    );
    expect(container.querySelector('section > div')?.innerHTML).toBe(
      '<span class="text-xs font-semibold text-muted">Configurações</span>',
    );
  });
});
