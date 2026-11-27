import type { ReactElement } from 'react';
import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { NavItem } from './nav-item.primitive';

const NOTHING = (): void => undefined;
const BASE = 'flex h-8 items-center gap-2 rounded-md px-2 text-sm transition-colors';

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
      'lucide lucide-plug shrink-0 size-3.5',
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
});
