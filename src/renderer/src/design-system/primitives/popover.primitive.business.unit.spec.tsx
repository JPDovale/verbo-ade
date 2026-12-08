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
      'relative flex w-72 flex-col gap-3 rounded-xl border border-line glass p-3',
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
});
