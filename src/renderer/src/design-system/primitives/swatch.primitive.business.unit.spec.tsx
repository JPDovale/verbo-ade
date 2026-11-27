import type { ReactElement } from 'react';
import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Swatch } from './swatch.primitive';

const NOTHING = (): void => undefined;
const BASE = 'flex flex-col gap-1.5 rounded-lg border p-1.5 text-left transition-colors';
const WINDOW =
  '<span class="flex h-14 w-full overflow-hidden rounded-md border border-line bg-canvas" data-theme="dusk">' +
  '<span class="w-3 shrink-0 bg-chrome"></span><span class="flex flex-1 flex-col gap-1 p-2">' +
  '<span class="h-1.5 w-3/4 rounded-full bg-text"></span><span class="h-1.5 w-1/2 rounded-full bg-muted"></span>' +
  '<span class="mt-auto flex gap-1"><span class="size-2 rounded-full bg-accent"></span>' +
  '<span class="size-2 rounded-full bg-positive"></span><span class="size-2 rounded-full bg-danger"></span>' +
  '</span></span></span>';

/** O botão que o Swatch produz. */
function buttonOf(swatch: ReactElement): HTMLElement {
  return within(render(swatch).container).getByRole('button');
}

describe('Swatch', () => {
  test('[SWATCH-BUS-U01] is a little window painted with the colours of the theme, and its name', () => {
    const { container } = render(
      <Swatch name="Crepúsculo" onPress={NOTHING} selected={false} theme="dusk" />,
    );
    expect(container.innerHTML).toBe(
      `<button aria-pressed="false" class="${BASE} border-line hover:border-line-strong" type="button">${WINDOW}<span class="truncate px-0.5 text-xs text-muted">Crepúsculo</span></button>`,
    );
  });

  test('[SWATCH-BUS-U02] the chosen theme is pressed, with the accent border', () => {
    const button = buttonOf(<Swatch name="Crepúsculo" onPress={NOTHING} selected theme="dusk" />);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.className).toBe(`${BASE} border-accent`);
  });

  test('[SWATCH-BUS-U03] calls onPress when pressed', () => {
    const calls: string[] = [];
    const button = buttonOf(
      <Swatch
        name="Crepúsculo"
        onPress={() => calls.push('press')}
        selected={false}
        theme="dusk"
      />,
    );
    fireEvent.click(button);
    expect(calls).toStrictEqual(['press']);
  });
});
