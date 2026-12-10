import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Dropdown, type DropdownProps } from './dropdown.primitive';

const ITEMS = [
  { id: 'dusk', content: 'Crepúsculo' },
  { id: 'dawn', content: 'Aurora' },
  { id: 'noon', content: 'Meio-dia' },
] as const;

const TRIGGER =
  'flex items-center text-left transition-colors h-8 w-56 max-w-full gap-2 rounded-lg bg-line px-2 hover:bg-line-strong';
/** A caixa da lista, fora a âncora (onde ela abre em relação ao botão). */
const LIST_BOX =
  'no-drag scrollbar-none flex max-h-80 w-64 flex-col gap-0.5 overflow-x-hidden overflow-y-auto rounded-xl border border-line bg-canvas p-1 text-text';
const LIST = `${LIST_BOX} anchored-below-end`;
const OPTION = 'flex h-9 shrink-0 items-center gap-2 rounded-lg px-1.5 text-left transition-colors';

/** Monta o Dropdown com as três opções, anotando cada escolha. */
function dropdown(selected: string) {
  const chosen: string[] = [];
  const { container } = render(
    <Dropdown
      items={ITEMS}
      label="Hora"
      onChoose={(id) => chosen.push(id)}
      selected={selected}
      value="Crepúsculo"
    />,
  );
  const view = within(container);
  return { chosen, container, view, trigger: view.getByRole('button', { name: 'Hora' }) };
}

/** As opções abertas como quem usa o app as vê: o texto, se está marcada e o estilo. */
function optionsOf(container: HTMLElement) {
  return Array.from(container.querySelectorAll('button[aria-pressed]')).map((button) => ({
    text: button.textContent,
    pressed: button.getAttribute('aria-pressed'),
    check: button.querySelector('svg')?.getAttribute('class') ?? null,
    className: button.className,
  }));
}

/** Abre o Dropdown no jeito dado e devolve as classes da lista aberta. */
function listOf(variant: NonNullable<DropdownProps['variant']>) {
  const { container } = render(
    <Dropdown
      items={ITEMS}
      label="Hora"
      onChoose={() => {}}
      selected="dusk"
      value="Crepúsculo"
      variant={variant}
    />,
  );
  fireEvent.click(within(container).getByRole('button', { name: 'Hora' }));
  return container.querySelector('[popover]')?.className;
}

describe('Dropdown', () => {
  test('[DROPDO-BUS-U01] closed, is a button named by the label showing the chosen option and a chevron', () => {
    const { container, trigger } = dropdown('dusk');
    expect(container.firstElementChild?.className).toBe('no-drag relative min-w-0');
    expect(trigger.className).toBe(TRIGGER);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(trigger.textContent).toBe('Crepúsculo');
    expect(trigger.firstElementChild?.className).toBe('min-w-0 flex-1 truncate');
    expect(trigger.querySelector('svg')?.getAttribute('class')).toBe(
      'lucide lucide-chevrons-up-down shrink-0 size-4 text-faint',
    );
    expect(optionsOf(container)).toStrictEqual([]);
  });

  test('[DROPDO-BUS-U02] pressing it opens, below, a list with every option, one per line (cut short, never scrolling sideways, with no visible scrollbar), the chosen one marked with a check', () => {
    const { container, trigger } = dropdown('dawn');
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const list = container.firstElementChild?.children[1];
    expect(list?.className).toBe(LIST);
    expect(list?.children).toHaveLength(3);
    expect(optionsOf(container)).toStrictEqual([
      { text: 'Crepúsculo', pressed: 'false', check: null, className: `${OPTION} hover:bg-line` },
      {
        text: 'Aurora',
        pressed: 'true',
        check: 'lucide lucide-check shrink-0 size-4 text-accent',
        className: `${OPTION} bg-line`,
      },
      { text: 'Meio-dia', pressed: 'false', check: null, className: `${OPTION} hover:bg-line` },
    ]);
  });

  test('[DROPDO-BUS-U03] choosing an option hands its id to onChoose and closes the list', () => {
    const { chosen, container, view, trigger } = dropdown('dusk');
    fireEvent.click(trigger);
    fireEvent.click(view.getByText('Meio-dia'));
    expect(chosen).toStrictEqual(['noon']);
    expect(optionsOf(container)).toStrictEqual([]);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  test('[DROPDO-BUS-U04] pressing the button again closes the list without choosing', () => {
    const { chosen, container, trigger } = dropdown('dusk');
    fireEvent.click(trigger);
    fireEvent.click(trigger);
    expect(optionsOf(container)).toStrictEqual([]);
    expect(chosen).toStrictEqual([]);
  });

  test('[DROPDO-BUS-U05] Esc, on the button or on an option, closes the list without choosing', () => {
    const { chosen, container, view, trigger } = dropdown('dusk');
    fireEvent.click(trigger);
    fireEvent.keyDown(view.getByText('Aurora'), { key: 'Escape' });
    expect(optionsOf(container)).toStrictEqual([]);
    fireEvent.click(trigger);
    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(optionsOf(container)).toHaveLength(3);
    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(optionsOf(container)).toStrictEqual([]);
    expect(chosen).toStrictEqual([]);
  });

  test('[DROPDO-BUS-U06] a press outside closes the list, a press inside it does not', () => {
    const { container, view, trigger } = dropdown('dusk');
    fireEvent.click(trigger);
    fireEvent.pointerDown(view.getByText('Aurora'));
    expect(optionsOf(container)).toHaveLength(3);
    fireEvent.pointerDown(document.body);
    expect(optionsOf(container)).toStrictEqual([]);
  });

  test('[DROPDO-BUS-U07] with groups, opens on the group of the chosen option, the groups as icons in a bar on the left', () => {
    const { container } = render(
      <Dropdown
        groups={[
          {
            id: 'claude-code',
            label: 'Claude Code',
            content: 'C',
            items: [{ id: 'opus', content: 'Opus' }],
          },
          { id: 'codex', label: 'Codex', content: 'X', items: [{ id: 'sol', content: 'Sol' }] },
        ]}
        label="Modelo"
        onChoose={() => {}}
        selected="sol"
        value="Sol"
      />,
    );
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Modelo' }));
    expect(view.getByRole('button', { name: 'Codex' }).getAttribute('aria-current')).toBe('true');
    expect(view.getByRole('button', { name: 'Claude Code' }).getAttribute('aria-current')).toBe(
      null,
    );
    expect(view.getByRole('button', { name: 'Sol' }).getAttribute('aria-pressed')).toBe('true');
    expect(view.queryByRole('button', { name: 'Opus' })).toBe(null);
    expect(view.getByRole('button', { name: 'Codex' }).textContent).toBe('X');
    expect(view.getByRole('button', { name: 'Codex' }).getAttribute('title')).toBe('Codex');
    expect(container.firstElementChild?.children[1]?.className).toBe(
      'no-drag flex w-72 overflow-hidden rounded-xl border border-line bg-canvas text-text anchored-below-end',
    );
  });

  test('[DROPDO-BUS-U08] a group swaps the options without closing; choosing one closes', () => {
    const chosen: string[] = [];
    const { container } = render(
      <Dropdown
        groups={[
          {
            id: 'claude-code',
            label: 'Claude Code',
            content: 'C',
            items: [{ id: 'opus', content: 'Opus' }],
          },
          { id: 'codex', label: 'Codex', content: 'X', items: [{ id: 'sol', content: 'Sol' }] },
        ]}
        label="Modelo"
        onChoose={(id) => chosen.push(id)}
        selected="opus"
        value="Opus"
      />,
    );
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Modelo' }));
    fireEvent.click(view.getByRole('button', { name: 'Codex' }));
    expect(view.queryByRole('button', { name: 'Opus' })).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Sol' }));
    expect(chosen).toStrictEqual(['sol']);
    expect(view.queryByRole('button', { name: 'Codex' })).toBe(null);
  });

  test('[DROPDO-BUS-U09] as a chip, the button is as wide as its text and the list opens above, on the left', () => {
    const { container } = render(
      <Dropdown
        items={ITEMS}
        label="Hora"
        onChoose={() => {}}
        selected="dusk"
        value="Crepúsculo"
        variant="chip"
      />,
    );
    const trigger = within(container).getByRole('button', { name: 'Hora' });
    expect(trigger.className).toBe(
      'flex items-center text-left transition-colors h-7 max-w-48 gap-1 rounded-md px-1.5 hover:bg-line',
    );
    fireEvent.click(trigger);
    expect(container.firstElementChild?.children[1]?.className).toBe(
      `${LIST_BOX} anchored-above-start`,
    );
  });

  test('[DROPDO-BUS-U10] with a heading, the open list starts with what the choice is about, and a line below', () => {
    const { container } = render(
      <Dropdown
        heading={{ title: 'Sandbox', hint: 'O que os comandos podem tocar.' }}
        items={ITEMS}
        label="Sandbox"
        onChoose={() => {}}
        selected="dusk"
        value="Crepúsculo"
      />,
    );
    fireEvent.click(within(container).getByRole('button', { name: 'Sandbox' }));
    const heading = within(container).getByText('Sandbox', { selector: 'span' }).parentElement;
    expect(heading?.className).toBe('flex flex-col gap-0.5 border-b border-line px-1.5 pt-1 pb-2');
    expect(heading?.textContent).toBe('SandboxO que os comandos podem tocar.');
    expect(heading?.parentElement?.firstElementChild).toBe(heading);
  });

  test('[DROPDO-BUS-U11] actions sit on top of the list, with a line below, before the options; choosing one closes the list and does it, without choosing an option', () => {
    const chosen: string[] = [];
    const done: string[] = [];
    const { container } = render(
      <Dropdown
        actions={[
          { id: 'open', icon: 'add', label: 'Abrir projeto', onChoose: () => done.push('open') },
          {
            id: 'close',
            icon: 'close',
            label: 'Fechar Loja',
            tone: 'danger',
            onChoose: () => done.push('close'),
          },
        ]}
        items={ITEMS}
        label="Projeto"
        onChoose={(id) => chosen.push(id)}
        selected="dusk"
        value="Crepúsculo"
      />,
    );
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Projeto' }));
    const open = view.getByRole('button', { name: 'Abrir projeto' });
    expect(open.parentElement?.nextElementSibling?.textContent).toBe('Crepúsculo');
    expect(open.parentElement?.className).toBe(
      'mb-0.5 flex flex-col gap-0.5 border-b border-line pb-1',
    );
    expect(open.className).toBe(
      'flex h-9 shrink-0 items-center gap-2 rounded-lg px-1.5 text-left transition-colors hover:bg-line text-text',
    );
    expect(view.getByRole('button', { name: 'Fechar Loja' }).className).toBe(
      'flex h-9 shrink-0 items-center gap-2 rounded-lg px-1.5 text-left transition-colors hover:bg-line text-danger',
    );
    fireEvent.click(open);
    expect(view.queryByRole('button', { name: 'Abrir projeto' })).toBe(null);
    expect(done).toStrictEqual(['open']);
    expect(chosen).toStrictEqual([]);
  });

  test('[DROPDO-BUS-U12] open, the list (plain or with groups) is a manual popover kept inside the dropdown, and a press inside it does not close it', () => {
    const { container, trigger } = dropdown('dusk');
    fireEvent.click(trigger);
    const list = container.querySelector('[popover]');
    expect(list?.getAttribute('popover')).toBe('manual');
    expect(list?.parentElement).toBe(container.firstElementChild);
    fireEvent.pointerDown(within(container).getByText('Aurora'));
    expect(container.querySelector('[popover]')).toBe(list);
    const grouped = render(
      <Dropdown
        groups={[
          {
            id: 'claude-code',
            label: 'Claude Code',
            content: 'C',
            items: [{ id: 'opus', content: 'Opus' }],
          },
          { id: 'codex', label: 'Codex', content: 'X', items: [{ id: 'sol', content: 'Sol' }] },
        ]}
        label="Modelo"
        onChoose={() => {}}
        selected="opus"
        value="Opus"
        variant="chip"
      />,
    );
    const view = within(grouped.container);
    fireEvent.click(view.getByRole('button', { name: 'Modelo' }));
    const popup = grouped.container.querySelector('[popover]');
    expect(popup?.getAttribute('popover')).toBe('manual');
    expect(popup?.parentElement).toBe(grouped.container.firstElementChild);
    expect(popup?.className).toBe(
      'no-drag flex w-72 overflow-hidden rounded-xl border border-line bg-canvas text-text anchored-above-start',
    );
    fireEvent.pointerDown(view.getByRole('button', { name: 'Codex' }));
    fireEvent.click(view.getByRole('button', { name: 'Codex' }));
    expect(grouped.container.querySelector('[popover]')).toBe(popup);
    expect(view.getByRole('button', { name: 'Sol' }).getAttribute('aria-pressed')).toBe('false');
  });

  test('[DROPDO-BUS-U13] each variant anchors the list to the button on its own side: below on the right, below on the left or above on the left', () => {
    expect(listOf('field')).toBe(`${LIST_BOX} anchored-below-end`);
    expect(listOf('wide')).toBe(`${LIST_BOX} anchored-below-start`);
    expect(listOf('header')).toBe(`${LIST_BOX} anchored-below-start`);
    expect(listOf('end')).toBe(`${LIST_BOX} anchored-below-end`);
    expect(listOf('chip')).toBe(`${LIST_BOX} anchored-above-start`);
  });

  test('[DROPDO-BUS-U14] closed, nothing is left in the top layer; opening and closing works where the page cannot raise a popover', () => {
    const { container, trigger } = dropdown('dusk');
    expect(typeof container.showPopover).toBe('undefined');
    expect(container.querySelector('[popover]')).toBe(null);
    fireEvent.click(trigger);
    expect(container.querySelector('[popover]')?.getAttribute('popover')).toBe('manual');
    fireEvent.click(trigger);
    expect(container.querySelector('[popover]')).toBe(null);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });
});
