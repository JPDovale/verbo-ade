import type { ReactElement } from 'react';
import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { NavItem } from './nav-item.primitive';

const NOTHING = (): void => undefined;
const BASE =
  'flex shrink-0 items-center gap-3 rounded-lg px-2.5 text-left text-sm transition-colors h-9';

/** O botão que o NavItem produz. */
function buttonOf(item: ReactElement): HTMLElement {
  return within(render(item).container).getByRole('button');
}

describe('NavItem', () => {
  test('[NAVITM-BUS-U01] is a button with the small icon and the name, muted while not open', () => {
    const button = buttonOf(
      <NavItem active={false} icon="connections" label="Conexões" onPress={NOTHING} />,
    );
    expect(button.getAttribute('type')).toBe('button');
    expect(button.getAttribute('aria-current')).toBe(null);
    expect(button.className).toBe(`${BASE} text-muted hover:bg-line hover:text-text`);
    expect(button.querySelector('svg')?.getAttribute('class')).toBe(
      'lucide lucide-plug shrink-0 size-4',
    );
    expect(button.textContent).toBe('Conexões');
  });

  test('[NAVITM-BUS-U02] the open page is the current one, highlighted', () => {
    const button = buttonOf(
      <NavItem active icon="appearance" label="Aparência" onPress={NOTHING} />,
    );
    expect(button.getAttribute('aria-current')).toBe('page');
    expect(button.className).toBe(`${BASE} bg-line text-text`);
  });

  test('[NAVITM-BUS-U03] calls onPress when pressed', () => {
    const calls: string[] = [];
    const button = buttonOf(
      <NavItem
        active={false}
        icon="appearance"
        label="Aparência"
        onPress={() => calls.push('press')}
      />,
    );
    fireEvent.click(button);
    expect(calls).toStrictEqual(['press']);
  });

  test('[NAVITM-BUS-U04] a drawing takes the place of the icon, and a detail sits faint under the name', () => {
    const button = buttonOf(
      <NavItem
        active={false}
        detail="Vega"
        label="Revisora"
        leading={<span data-drawing="star" />}
        onPress={NOTHING}
      />,
    );
    expect(button.innerHTML).toBe(
      '<span data-drawing="star"></span><span class="flex min-w-0 flex-col"><span class="truncate">Revisora</span><span class="truncate text-xs text-faint">Vega</span></span>',
    );
  });

  test('[NAVITM-BUS-U05] roomy, is taller: for agents and rooms, with the drawing, the name and the detail', () => {
    const button = buttonOf(
      <NavItem active={false} height="roomy" label="Revisora" onPress={NOTHING} />,
    );
    expect(button.className).toBe(
      'flex shrink-0 items-center gap-3 rounded-lg px-2.5 text-left text-sm transition-colors h-14 text-muted hover:bg-line hover:text-text',
    );
  });

  test('[NAVITM-BUS-U06] roomy, the drawing sits in the middle of a fixed square, so drawings of any size line up', () => {
    const button = buttonOf(
      <NavItem
        active={false}
        height="roomy"
        label="Oi"
        leading={<span data-drawing="mark" />}
        onPress={NOTHING}
      />,
    );
    expect(button.firstElementChild?.outerHTML).toBe(
      '<span class="flex size-10 shrink-0 items-center justify-center"><span data-drawing="mark"></span></span>',
    );
  });

  test('[NAVITM-BUS-U07] with an action, the whole line lights up, the action inside the highlight', () => {
    const { container } = render(
      <NavItem
        accessory={<a href="https://github.com/ana/loja/pull/7">PR</a>}
        active
        label="Login"
        onPress={NOTHING}
      />,
    );
    const line = container.firstElementChild;
    expect(line?.className).toBe(
      'flex shrink-0 items-center gap-1.5 rounded-lg pr-2.5 transition-colors bg-line text-text',
    );
    expect(within(container).getByRole('button').className).toBe(`${BASE} min-w-0 flex-1`);
    expect(line?.lastElementChild?.textContent).toBe('PR');
  });

  test('[NAVITM-BUS-U08] with a menu, the right click opens its actions under the item; a press on the item closes it and opens the item', () => {
    const calls: string[] = [];
    const { container, unmount } = render(
      <NavItem
        active={false}
        label="Estética"
        menu={{
          title: 'Estética',
          items: [{ id: 'x', icon: 'remove', label: 'Apagar', onChoose: () => calls.push('x') }],
        }}
        onPress={() => calls.push('open')}
      />,
    );
    const view = within(container);
    expect(view.queryByRole('menu')).toBe(null);
    fireEvent.contextMenu(view.getByRole('button', { name: 'Estética' }));
    expect(view.getByRole('menu', { name: 'Estética' }).textContent).toBe('EstéticaApagar');
    fireEvent.click(view.getByRole('button', { name: 'Estética' }));
    expect(view.queryByRole('menu')).toBe(null);
    fireEvent.contextMenu(view.getByRole('button', { name: 'Estética' }));
    fireEvent.click(view.getByRole('menuitem', { name: 'Apagar' }));
    expect(calls).toStrictEqual(['open', 'x']);
    unmount();
  });

  test('[NAVITM-BUS-U09] without a menu, the right click does nothing', () => {
    const { container, unmount } = render(
      <NavItem active={false} label="Conexões" onPress={NOTHING} />,
    );
    const view = within(container);
    fireEvent.contextMenu(view.getByRole('button', { name: 'Conexões' }));
    expect(view.queryByRole('menu')).toBe(null);
    unmount();
  });

  test('[NAVITM-BUS-U10] icons with numbers can go under the name, and the item then says in words what they show', () => {
    const { container, unmount } = render(
      <NavItem
        active={false}
        facts={<span>2 · 1</span>}
        label="Testes"
        onPress={NOTHING}
        spoken="Testes 2 rodando · 1 na fila"
      />,
    );
    const item = within(container).getByRole('button', { name: 'Testes 2 rodando · 1 na fila' });
    expect(item.textContent).toBe('Testes2 · 1');
    expect(within(container).getByText('2 · 1').parentElement?.className).toBe(
      'flex min-w-0 items-center gap-2.5 text-xs text-faint',
    );
    unmount();
  });

  test('[NAVITM-BUS-U11] whole, the name cut short shows itself entire on hover; without it, no hint', () => {
    const label = 'verbo/limites-globais-e-painel-inferior-legivel';
    const whole = within(
      buttonOf(<NavItem active={false} label={label} onPress={NOTHING} whole />),
    ).getByText(label);
    expect(whole.className).toBe('truncate');
    expect(whole.getAttribute('title')).toBe(label);
    const plain = within(
      buttonOf(<NavItem active={false} label={label} onPress={NOTHING} />),
    ).getByText(label);
    expect(plain.className).toBe('truncate');
    expect(plain.getAttribute('title')).toBe(null);
  });
});
