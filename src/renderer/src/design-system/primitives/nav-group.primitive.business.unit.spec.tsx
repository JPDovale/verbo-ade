import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { NavGroup } from './nav-group.primitive';

describe('NavGroup', () => {
  test('[NAVGRO-BUS-U01] starts open, with the name and the detail on one line and what is inside below', () => {
    const { container } = render(
      <NavGroup detail="ana" title="Loja">
        <span>Chats</span>
      </NavGroup>,
    );
    const head = within(container).getByRole('button', { name: 'Loja – ana' });
    expect(head.getAttribute('aria-expanded')).toBe('true');
    expect(container.textContent).toBe('Loja– anaChats');
  });

  test('[NAVGRO-BUS-U02] pressing the name hides what is inside, and pressing again shows it', () => {
    const { container } = render(
      <NavGroup title="Pessoal">
        <span>Chats</span>
      </NavGroup>,
    );
    const head = within(container).getByRole('button', { name: 'Pessoal' });
    fireEvent.click(head);
    expect(head.getAttribute('aria-expanded')).toBe('false');
    expect(container.textContent).toBe('Pessoal');
    fireEvent.click(head);
    expect(container.textContent).toBe('PessoalChats');
  });

  test('[NAVGRO-BUS-U03] the right-click opens the menu of the group; without one, nothing opens', () => {
    const { container } = render(
      <>
        <NavGroup
          menu={{ items: [{ id: 'a', icon: 'close', label: 'Fechar', onChoose: () => {} }] }}
          title="Loja"
        >
          <span />
        </NavGroup>
        <NavGroup title="Pessoal">
          <span />
        </NavGroup>
      </>,
    );
    const view = within(container);
    fireEvent.contextMenu(view.getByRole('button', { name: 'Pessoal' }));
    expect(view.queryByRole('menu')).toBe(null);
    fireEvent.contextMenu(view.getByRole('button', { name: 'Loja' }));
    expect(view.getByRole('menu', { name: 'Loja' }).textContent).toBe('LojaFechar');
    fireEvent.click(view.getByRole('menuitem', { name: 'Fechar' }));
    expect(view.queryByRole('menu')).toBe(null);
  });

  test('[NAVGRO-BUS-U04] the + does its action at each press, opening no list', () => {
    const asked: string[] = [];
    const { container } = render(
      <NavGroup add={{ label: 'Novo chat em Loja', onPress: () => asked.push('a') }} title="Loja">
        <span />
      </NavGroup>,
    );
    const view = within(container);
    const add = view.getByRole('button', { name: 'Novo chat em Loja' });
    fireEvent.click(add);
    expect(asked).toStrictEqual(['a']);
    expect(view.queryByRole('menu')).toBe(null);
    fireEvent.click(add);
    expect(asked).toStrictEqual(['a', 'a']);
    expect(view.queryByRole('menu')).toBe(null);
  });

  test('[NAVGRO-BUS-U05] the buttons and the + sit inside the row of the name; pressing them does not fold the group', () => {
    const asked: string[] = [];
    const { container } = render(
      <NavGroup
        add={{ label: 'Adicionar', onPress: () => asked.push('add') }}
        buttons={[{ icon: 'gallery', label: 'Galeria', onPress: () => asked.push('gallery') }]}
        title="Loja"
      >
        <span>Chats</span>
      </NavGroup>,
    );
    const view = within(container);
    const head = view.getByRole('button', { name: 'Loja' });
    expect(view.getByRole('button', { name: 'Galeria' }).parentElement).toBe(head.parentElement);
    expect(view.getByRole('button', { name: 'Adicionar' }).parentElement).toBe(head.parentElement);
    fireEvent.click(view.getByRole('button', { name: 'Galeria' }));
    fireEvent.click(view.getByRole('button', { name: 'Adicionar' }));
    expect(asked).toStrictEqual(['gallery', 'add']);
    expect(head.getAttribute('aria-expanded')).toBe('true');
    expect(container.textContent).toBe('LojaChats');
  });

  test('[NAVGRO-BUS-U06] a + with its own action does it at once, opening no list and closing the menu of the group', () => {
    const done: string[] = [];
    const { container } = render(
      <NavGroup
        add={{ label: 'Novo chat em Loja', onPress: () => done.push('chat') }}
        menu={{ hint: '/loja', items: [] }}
        title="Loja"
      >
        <span>dentro</span>
      </NavGroup>,
    );
    const view = within(container);
    fireEvent.contextMenu(view.getByRole('button', { name: 'Loja' }));
    expect(view.getByRole('menu', { name: 'Loja' })).toBeInstanceOf(HTMLElement);
    fireEvent.click(view.getByRole('button', { name: 'Novo chat em Loja' }));
    expect(view.queryByRole('menu')).toBe(null);
    expect(done).toStrictEqual(['chat']);
  });
});
