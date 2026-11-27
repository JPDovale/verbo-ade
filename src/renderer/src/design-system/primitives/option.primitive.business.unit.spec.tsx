import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Option } from './option.primitive';

describe('Option', () => {
  test('[OPTION-BUS-U01] a chosen option is highlighted, with the check and the explanation below the name', () => {
    const { container } = render(
      <Option description="Banco relacional" label="Postgres" onPress={() => {}} selected />,
    );
    const button = within(container).getByRole('button');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.className).toBe(
      'flex w-full items-start gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors bg-line text-text',
    );
    expect(button.firstElementChild?.className).toBe('mt-0.5 flex ');
    expect(button.textContent).toBe('PostgresBanco relacional');
  });

  test('[OPTION-BUS-U02] an option not chosen hides the check, has no explanation when none is given, and pressing it calls onPress', () => {
    const pressed: string[] = [];
    const { container } = render(
      <Option label="SQLite" onPress={() => pressed.push('sqlite')} selected={false} />,
    );
    const button = within(container).getByRole('button');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.firstElementChild?.className).toBe('mt-0.5 flex invisible');
    expect(button.querySelectorAll('span.text-xs')).toHaveLength(0);
    fireEvent.click(button);
    expect(pressed).toStrictEqual(['sqlite']);
  });
});
