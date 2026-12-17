import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Tab } from './tab.primitive';

const BASE =
  'flex h-7 max-w-48 min-w-28 shrink-0 items-center gap-1 rounded-md pr-0.5 pl-2 text-xs transition-colors';

/** As classes das partes do botão da aba: o nome e o lugar do sinal. */
function partsOf(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('button > span'), (part) => part.className);
}

describe('Tab', () => {
  test('[TAB-BUS-U01] the name with its icon picks the tab, and the corner button closes it', () => {
    const pressed: string[] = [];
    const { container } = render(
      <Tab
        active={false}
        closeLabel="Fechar aba"
        icon="browser"
        label="Loja"
        onClose={() => pressed.push('close')}
        onPress={() => pressed.push('press')}
      />,
    );
    const view = within(container);
    expect(container.firstElementChild?.className).toBe(
      `${BASE} text-muted hover:bg-line hover:text-text`,
    );
    const pick = view.getByTitle('Loja');
    expect(pick.getAttribute('aria-current')).toBe(null);
    expect(pick.querySelector('svg')?.getAttribute('data-icon')).toBe('browser');
    fireEvent.click(pick);
    fireEvent.click(view.getByRole('button', { name: 'Fechar aba' }));
    expect(pressed).toStrictEqual(['press', 'close']);
  });

  test('[TAB-BUS-U02] the tab on show is highlighted, and a loading one spins', () => {
    const { container } = render(
      <Tab
        active
        busy
        closeLabel="Close tab"
        icon="agents"
        label="Example"
        onClose={() => {}}
        onPress={() => {}}
      />,
    );
    expect(container.firstElementChild?.className).toBe(`${BASE} bg-line text-text`);
    const pick = within(container).getByTitle('Example');
    expect(pick.getAttribute('aria-current')).toBe('page');
    expect(pick.querySelector('svg')?.getAttribute('data-icon')).toBe('loading');
  });

  test('[TAB-BUS-U03] without a way to close it, a tab has no close button', () => {
    const { container } = render(<Tab active icon="logs" label="Saída" onPress={() => {}} />);
    expect(container.querySelectorAll('button')).toHaveLength(1);
  });

  test('[TAB-BUS-U04] with a drag, the tab can be held and taken elsewhere; without one, it cannot', () => {
    const seen: string[] = [];
    const movable = render(
      <Tab
        active={false}
        icon="chats"
        label="Um"
        onDragEnd={() => seen.push('end')}
        onDragStart={() => seen.push('start')}
        onPress={() => {}}
      />,
    ).container.firstElementChild;
    const still = render(<Tab active icon="chats" label="Dois" onPress={() => {}} />).container
      .firstElementChild;
    fireEvent.dragStart(movable ?? document.body, { dataTransfer: { effectAllowed: '' } });
    fireEvent.dragEnd(movable ?? document.body);
    expect(seen).toStrictEqual(['start', 'end']);
    expect(movable?.getAttribute('draggable')).toBe('true');
    expect(still?.getAttribute('draggable')).toBe('false');
  });

  test('[TAB-BUS-U05] a sign of state sits after the name', () => {
    const { container } = render(
      <Tab active={false} icon="chats" label="Login" mark={<i>ponto</i>} onPress={() => {}} />,
    );
    expect(within(container).getByTitle('Login').textContent).toBe('Loginponto');
  });

  test('[TAB-BUS-U06] dimmed, the tab fades (what it shows is out of reach now) and still takes the press', () => {
    const pressed: string[] = [];
    const { container } = render(
      <Tab active={false} dim icon="chats" label="Pessoal" onPress={() => pressed.push('press')} />,
    );
    expect(container.firstElementChild?.className).toBe(
      `${BASE} text-muted hover:bg-line hover:text-text opacity-50`,
    );
    fireEvent.click(within(container).getByTitle('Pessoal'));
    expect(pressed).toStrictEqual(['press']);
  });

  test('[TAB-BUS-U07] the sign has a place of its own, the same with a sign or without, so the tab keeps its size; a long name is cut', () => {
    const marked = render(
      <Tab active={false} icon="folder" label="API" mark={<i>ponto</i>} onPress={() => {}} />,
    );
    const bare = render(<Tab active={false} dim icon="folder" label="API" onPress={() => {}} />);
    const slot = 'flex size-5 shrink-0 items-center justify-center gap-0.5';
    expect(partsOf(marked.container)).toStrictEqual(['truncate', slot]);
    expect(partsOf(bare.container)).toStrictEqual(['truncate', slot]);
    expect(marked.container.querySelector('button > span:last-child')?.innerHTML).toBe(
      '<i>ponto</i>',
    );
    expect(bare.container.querySelector('button > span:last-child')?.innerHTML).toBe('');
    expect(marked.container.firstElementChild?.className).toBe(
      `${BASE} text-muted hover:bg-line hover:text-text`,
    );
    expect(bare.container.firstElementChild?.className).toBe(
      `${BASE} text-muted hover:bg-line hover:text-text opacity-50`,
    );
  });
});
