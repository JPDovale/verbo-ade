import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Swatch } from './swatch.primitive';

const WINDOW =
  '<span class="flex h-6 w-9 shrink-0 overflow-hidden rounded bg-chrome p-0.5" data-theme="dusk">' +
  '<span class="w-1.5 shrink-0"></span><span class="flex flex-1 flex-col gap-0.5 rounded-sm bg-canvas p-1">' +
  '<span class="h-0.5 w-3/4 rounded-full bg-text"></span><span class="h-0.5 w-1/2 rounded-full bg-muted"></span>' +
  '<span class="mt-auto flex gap-0.5"><span class="size-1 rounded-full bg-accent"></span>' +
  '<span class="size-1 rounded-full bg-positive"></span><span class="size-1 rounded-full bg-danger"></span>' +
  '</span></span></span>';

describe('Swatch', () => {
  test('[SWATCH-BUS-U01] is a little window painted with the colours of the theme, beside its name', () => {
    const { container } = render(<Swatch name="Crepúsculo" theme="dusk" />);
    expect(container.innerHTML).toBe(
      `<span class="flex min-w-0 flex-1 flex-row items-center gap-2.5">${WINDOW}<span class="truncate text-sm text-text">Crepúsculo</span></span>`,
    );
  });

  test('[SWATCH-BUS-U02] only the window takes the theme; the name keeps the colours of the app', () => {
    const { container } = render(<Swatch name="Crepúsculo" theme="dusk" />);
    expect(container.querySelectorAll('[data-theme]')).toHaveLength(1);
    expect(container.querySelector('.truncate')?.closest('[data-theme]')).toBe(null);
  });

  test('[SWATCH-BUS-U03] paints the window with the theme it is given', () => {
    const { container } = render(<Swatch name="Aurora" theme="dawn" />);
    expect(container.querySelector('[data-theme]')?.getAttribute('data-theme')).toBe('dawn');
  });
});
