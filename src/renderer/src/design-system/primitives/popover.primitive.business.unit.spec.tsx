import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Popover } from './popover.primitive';

describe('Popover', () => {
  test('[POPOVR-BUS-U01] pressing the button opens the panel above it, on the right, and tells it opened', () => {
    const opened: string[] = [];
    const { container } = render(
      <Popover label="Uso de Casa" onOpen={() => opened.push('open')} trigger={<span>C</span>}>
        <span>detalhes</span>
      </Popover>,
    );
    const button = within(container).getByRole('button', { name: 'Uso de Casa' });
    expect(within(container).queryByText('detalhes')).toBe(null);
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    const panel = within(container).getByText('detalhes').parentElement;
    expect(panel?.className).toBe(
      'scrollbar-none flex max-h-popover w-72 flex-col gap-3 overflow-x-hidden overflow-y-auto rounded-xl border border-line bg-canvas p-3 *:shrink-0',
    );
    expect(panel?.parentElement?.className).toBe('absolute right-0 bottom-full z-20 pb-1.5');
    expect(opened).toStrictEqual(['open']);
  });

  test('[POPOVR-BUS-U02] the button again, a press outside or Esc closes it', () => {
    const { container } = render(
      <Popover label="Uso" trigger={<span>C</span>}>
        <span>detalhes</span>
      </Popover>,
    );
    const button = within(container).getByRole('button', { name: 'Uso' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(within(container).queryByText('detalhes')).toBe(null);
    fireEvent.click(button);
    fireEvent.pointerDown(document.body);
    expect(within(container).queryByText('detalhes')).toBe(null);
    fireEvent.click(button);
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(within(container).queryByText('detalhes')).toBe(null);
  });

  test('[POPOVR-BUS-U03] the pointer over it opens the panel, and leaving closes it', () => {
    const opened: string[] = [];
    const { container } = render(
      <Popover label="Uso" onOpen={() => opened.push('open')} trigger={<span>C</span>}>
        <span>detalhes</span>
      </Popover>,
    );
    const root = within(container).getByRole('button', { name: 'Uso' }).parentElement ?? container;
    fireEvent.pointerEnter(root);
    expect(within(container).getByText('detalhes').textContent).toBe('detalhes');
    fireEvent.pointerEnter(root);
    expect(opened).toStrictEqual(['open']);
    fireEvent.pointerLeave(root);
    expect(within(container).queryByText('detalhes')).toBe(null);
  });

  test('[POPOVR-BUS-U04] the wide panel holds longer lines (the details of a machine)', () => {
    const { container } = render(
      <Popover label="Uso de Forja" trigger={<span>F</span>} width="wide">
        <span>detalhes</span>
      </Popover>,
    );
    fireEvent.click(within(container).getByRole('button', { name: 'Uso de Forja' }));
    expect(within(container).getByText('detalhes').parentElement?.className).toBe(
      'scrollbar-none flex max-h-popover w-80 flex-col gap-3 overflow-x-hidden overflow-y-auto rounded-xl border border-line bg-canvas p-3 *:shrink-0',
    );
  });

  test('[POPOVR-BUS-U05] the button is as tall as every item of the bar (inside a frame, the frame border fits in the same height), with the same room around and between what it shows', () => {
    const { container } = render(
      <Popover label="Uso de Casa" trigger={<span>C</span>}>
        <span>detalhes</span>
      </Popover>,
    );
    const button = within(container).getByRole('button', { name: 'Uso de Casa' });
    expect(button.className).toBe(
      'flex items-center gap-2 rounded-md px-2 transition-colors hover:bg-line',
    );
    expect(button.parentElement?.className).toBe('no-drag relative flex h-7 max-h-full');
  });

  test('[POPOVR-BUS-U06] aligned to the left, the panel opens above the button from its left edge, as wide as always, and closes the same way', () => {
    const opened: string[] = [];
    const { container } = render(
      <Popover
        align="left"
        label="Uso de Casa"
        onOpen={() => opened.push('open')}
        trigger={<span>C</span>}
      >
        <span>detalhes</span>
      </Popover>,
    );
    const button = within(container).getByRole('button', { name: 'Uso de Casa' });
    fireEvent.click(button);
    const panel = within(container).getByText('detalhes').parentElement;
    expect(panel?.className).toBe(
      'scrollbar-none flex max-h-popover w-72 flex-col gap-3 overflow-x-hidden overflow-y-auto rounded-xl border border-line bg-canvas p-3 *:shrink-0',
    );
    expect(panel?.parentElement?.className).toBe('absolute left-0 bottom-full z-20 pb-1.5');
    expect(opened).toStrictEqual(['open']);
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(within(container).queryByText('detalhes')).toBe(null);
  });
});
