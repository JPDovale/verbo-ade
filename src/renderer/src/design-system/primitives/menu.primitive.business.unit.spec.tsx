import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Menu } from './menu.primitive';

/** O menu com uma ação comum e uma perigosa, anotando o que foi pedido. */
function menuOf(asked: string[]) {
  return render(
    <Menu
      hint="/loja"
      items={[
        { id: 'a', icon: 'settings', label: 'Configurar', onChoose: () => asked.push('a') },
        {
          id: 'b',
          icon: 'close',
          label: 'Fechar',
          tone: 'danger',
          onChoose: () => asked.push('b'),
        },
      ]}
      onDismiss={() => asked.push('dismiss')}
      title="Loja"
    />,
  );
}

describe('Menu', () => {
  test('[MENU-BUS-U01] shows what it is about and its actions, the first one focused', () => {
    const { container, unmount } = menuOf([]);
    const view = within(container);
    expect(view.getByRole('menu', { name: 'Loja' }).textContent).toBe('Loja/lojaConfigurarFechar');
    expect(document.activeElement).toBe(view.getByRole('menuitem', { name: 'Configurar' }));
    expect(view.getByRole('menuitem', { name: 'Fechar' }).className.split(' ').at(-1)).toBe(
      'text-danger',
    );
    unmount();
  });

  test('[MENU-BUS-U02] choosing an action dismisses the menu and does it', () => {
    const asked: string[] = [];
    const { container, unmount } = menuOf(asked);
    fireEvent.click(within(container).getByRole('menuitem', { name: 'Fechar' }));
    expect(asked).toStrictEqual(['dismiss', 'b']);
    unmount();
  });

  test('[MENU-BUS-U03] Escape and a press outside dismiss it; a press inside does not', () => {
    const asked: string[] = [];
    const { container, unmount } = menuOf(asked);
    fireEvent.pointerDown(within(container).getByRole('menu'));
    expect(asked).toStrictEqual([]);
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.pointerDown(document.body);
    expect(asked).toStrictEqual(['dismiss', 'dismiss']);
    unmount();
  });

  test('[MENU-BUS-U04] an action out of reach shows faded, says why on hover and cannot be chosen', () => {
    const asked: string[] = [];
    const { container, unmount } = render(
      <Menu
        items={[
          {
            id: 'arquivar',
            icon: 'archive',
            label: 'Arquivar',
            disabled: true,
            hint: 'Tem um PR aberto',
            onChoose: () => asked.push('arquivar'),
          },
        ]}
        onDismiss={() => asked.push('dismiss')}
        title="Loja"
      />,
    );
    const item = within(container).getByRole('menuitem', { name: 'Arquivar' });
    expect(item.hasAttribute('disabled')).toBe(true);
    expect(item.getAttribute('title')).toBe('Tem um PR aberto');
    fireEvent.click(item);
    expect(asked).toStrictEqual([]);
    unmount();
  });
});
