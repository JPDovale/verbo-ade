import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Drawer } from './drawer.primitive';

describe('Drawer', () => {
  test('[DRAWER-BUS-U01] a section with its name, actions, tabs and screens', () => {
    const { container } = render(
      <Drawer
        actions={<span>ações</span>}
        label="Terminal · main"
        tabs={<nav>abas</nav>}
        width={20}
      >
        <p>tela</p>
      </Drawer>,
    );
    const section = within(container).getByRole('region', { name: 'Terminal · main' });
    expect(section.className).toBe('flex flex-col min-w-0 border-l border-line w-20/48');
    expect(section.textContent).toBe('Terminal · mainaçõesabastela');
  });

  test('[DRAWER-BUS-U02] maximized, it covers what shares the space with it', () => {
    const { container } = render(
      <Drawer actions={null} label="Terminal" maximized tabs={null} width={20}>
        tela
      </Drawer>,
    );
    expect(within(container).getByRole('region', { name: 'Terminal' }).className).toBe(
      'flex flex-col absolute inset-0 z-20 bg-canvas',
    );
  });
});
