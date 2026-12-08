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
        '<div class="flex h-9 items-center justify-between pr-1 pl-2.5"><span class="text-xs font-medium text-muted">Agentes</span><button type="button">+</button></div>' +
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
      '<span class="text-xs font-medium text-muted">Configurações</span>',
    );
  });

  test('[NAVSEC-BUS-U03] without a title, shows only the items; a block and a nested one have no line', () => {
    const { container } = render(
      <>
        <NavSection level="block">
          <span>Novo chat</span>
        </NavSection>
        <NavSection level="nested">
          <span>Oi</span>
        </NavSection>
      </>,
    );
    const [block, nested] = Array.from(container.querySelectorAll('section'));
    expect(block?.className).toBe('flex shrink-0 flex-col gap-0.5 p-2');
    expect(block?.innerHTML).toBe('<span>Novo chat</span>');
    expect(nested?.className).toBe('flex flex-col gap-1 not-first:pt-3');
    expect(nested?.innerHTML).toBe('<span>Oi</span>');
  });
});
