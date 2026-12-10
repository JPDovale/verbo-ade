import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { HoverCard } from './hover-card.primitive';

describe('HoverCard', () => {
  test('[HOVERC-BUS-U01] focusing what it wraps shows the details at once, in the app background, and leaving closes them', () => {
    const view = within(
      render(
        <HoverCard content={<span>detalhes</span>} width="wide">
          <button type="button">PR</button>
        </HoverCard>,
      ).container,
    );
    expect(view.queryByRole('tooltip')).toBe(null);
    fireEvent.focus(view.getByRole('button', { name: 'PR' }));
    const card = view.getByRole('tooltip');
    expect(card.textContent).toBe('detalhes');
    expect(card.getAttribute('popover')).toBe('manual');
    expect(card.className).toBe(
      'anchored flex flex-col rounded-xl border border-line bg-canvas text-left text-xs text-text w-80 gap-3 overflow-x-hidden p-3',
    );
    fireEvent.blur(view.getByRole('button', { name: 'PR' }));
    expect(view.queryByRole('tooltip')).toBe(null);
  });

  test('[HOVERC-BUS-U02] the mouse opens it after a short wait, Esc closes it, and leaving closes it too', async () => {
    const view = within(
      render(
        <HoverCard content="3 execuções" layout="column">
          <span>coluna</span>
        </HoverCard>,
      ).container,
    );
    const wrapper = view.getByText('coluna').parentElement ?? document.body;
    expect(wrapper.className).toBe('flex h-full min-w-0 flex-1');
    fireEvent.pointerEnter(wrapper);
    expect(view.queryByRole('tooltip')).toBe(null);
    expect((await view.findByRole('tooltip')).className).toBe(
      'anchored flex flex-col rounded-xl border border-line bg-canvas text-left text-xs text-text w-max max-w-64 gap-1 px-2.5 py-2',
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(view.queryByRole('tooltip')).toBe(null);
    fireEvent.pointerEnter(wrapper);
    expect((await view.findByRole('tooltip')).textContent).toBe('3 execuções');
    fireEvent.pointerLeave(wrapper);
    await waitFor(() => expect(view.queryByRole('tooltip')).toBe(null));
  });

  test('[HOVERC-BUS-U03] while the content is not ready it stays closed, asking for it once, and opens complete when it is', async () => {
    const intents: string[] = [];
    const card = (ready: boolean) => (
      <HoverCard content="dados do PR" onIntent={() => intents.push('quer ver')} ready={ready}>
        <button type="button">PR</button>
      </HoverCard>
    );
    const { container, rerender } = render(card(false));
    const view = within(container);
    fireEvent.focus(view.getByRole('button', { name: 'PR' }));
    fireEvent.pointerEnter(view.getByRole('button', { name: 'PR' }));
    expect(view.queryByRole('tooltip')).toBe(null);
    expect(intents).toStrictEqual(['quer ver']);
    rerender(card(true));
    expect((await view.findByRole('tooltip')).textContent).toBe('dados do PR');
  });

  test('[HOVERC-BUS-U04] wrapping an item of a list, it stretches the item to its line and opens as wide as it', () => {
    const view = within(
      render(
        <HoverCard content="execuções" layout="stretch" width="anchor">
          <button type="button">Testes</button>
        </HoverCard>,
      ).container,
    );
    const button = view.getByRole('button', { name: 'Testes' });
    expect(button.parentElement?.className).toBe('flex w-full min-w-0 flex-col');
    fireEvent.focus(button);
    expect(view.getByRole('tooltip').className).toBe(
      'anchored flex flex-col rounded-xl border border-line bg-canvas text-left text-xs text-text anchor-width gap-2 p-2.5',
    );
  });

  test('[HOVERC-BUS-U05] the wide card cuts what does not fit sideways (it still scrolls down); the short tip does not', () => {
    const wide = within(
      render(
        <HoverCard content="detalhes do PR" width="wide">
          <button type="button">PR</button>
        </HoverCard>,
      ).container,
    );
    fireEvent.focus(wide.getByRole('button', { name: 'PR' }));
    expect(wide.getByRole('tooltip').className).toBe(
      'anchored flex flex-col rounded-xl border border-line bg-canvas text-left text-xs text-text w-80 gap-3 overflow-x-hidden p-3',
    );
    const tip = within(
      render(
        <HoverCard content="3 execuções">
          <button type="button">Coluna</button>
        </HoverCard>,
      ).container,
    );
    fireEvent.focus(tip.getByRole('button', { name: 'Coluna' }));
    expect(tip.getByRole('tooltip').className).toBe(
      'anchored flex flex-col rounded-xl border border-line bg-canvas text-left text-xs text-text w-max max-w-64 gap-1 px-2.5 py-2',
    );
  });

  test('[HOVERC-BUS-U06] wrapping an item of the status bar, it does not shrink below the smallest size of what it wraps', () => {
    const view = within(
      render(
        <HoverCard content="detalhes" layout="item" width="wide">
          <button type="button">Testes</button>
        </HoverCard>,
      ).container,
    );
    const button = view.getByRole('button', { name: 'Testes' });
    expect(button.parentElement?.className).toBe('inline-flex');
    fireEvent.focus(button);
    expect(view.getByRole('tooltip').textContent).toBe('detalhes');
  });
});
