import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Icon } from './icon.primitive';

/** A classe do desenho que o Icon produz. */
function classOf(icon: ReactElement): string | null | undefined {
  return render(icon).container.querySelector('svg')?.getAttribute('class');
}

describe('Icon', () => {
  test('[ICON-BUS-U01] draws the lucide icon in the medium size by default, decorative, with a thin stroke and the colour around it', () => {
    const { container } = render(<Icon name="close" />);
    expect(container.innerHTML).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-x shrink-0 size-4.5" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>',
    );
  });

  test('[ICON-BUS-U02] takes the tiny, small or medium size of the theme', () => {
    expect(classOf(<Icon name="add" size="tiny" />)).toBe('lucide lucide-plus shrink-0 size-3');
    expect(classOf(<Icon name="add" size="small" />)).toBe('lucide lucide-plus shrink-0 size-3.5');
    expect(classOf(<Icon name="add" size="medium" />)).toBe('lucide lucide-plus shrink-0 size-4.5');
  });

  test('[ICON-BUS-U03] takes the inherited, faint, positive or accent tone', () => {
    expect(classOf(<Icon name="ok" tone="inherit" />)).toBe(
      'lucide lucide-check shrink-0 size-4.5',
    );
    expect(classOf(<Icon name="ok" tone="faint" />)).toBe(
      'lucide lucide-check shrink-0 size-4.5 text-faint',
    );
    expect(classOf(<Icon name="ok" tone="positive" />)).toBe(
      'lucide lucide-check shrink-0 size-4.5 text-positive',
    );
    expect(classOf(<Icon name="ok" tone="accent" />)).toBe(
      'lucide lucide-check shrink-0 size-4.5 text-accent',
    );
  });

  test('[ICON-BUS-U04] the loading icon spins, after the size and the tone', () => {
    expect(classOf(<Icon name="loading" />)).toBe(
      'lucide lucide-loader-circle lucide-loader-2 shrink-0 size-4.5 animate-spin',
    );
    expect(classOf(<Icon name="loading" size="small" tone="accent" />)).toBe(
      'lucide lucide-loader-circle lucide-loader-2 shrink-0 size-3.5 text-accent animate-spin',
    );
  });

  test('[ICON-BUS-U05] draws each icon of the app by what it means', () => {
    expect(classOf(<Icon name="agents" />)).toBe('lucide lucide-bot shrink-0 size-4.5');
    expect(classOf(<Icon name="settings" />)).toBe('lucide lucide-settings shrink-0 size-4.5');
    expect(classOf(<Icon name="minimize" />)).toBe('lucide lucide-minus shrink-0 size-4.5');
    expect(classOf(<Icon name="maximize" />)).toBe('lucide lucide-square shrink-0 size-4.5');
    expect(classOf(<Icon name="restore" />)).toBe('lucide lucide-copy shrink-0 size-4.5');
    expect(classOf(<Icon name="close" />)).toBe('lucide lucide-x shrink-0 size-4.5');
    expect(classOf(<Icon name="add" />)).toBe('lucide lucide-plus shrink-0 size-4.5');
    expect(classOf(<Icon name="login" />)).toBe('lucide lucide-log-in shrink-0 size-4.5');
    expect(classOf(<Icon name="test" />)).toBe('lucide lucide-play shrink-0 size-4.5');
    expect(classOf(<Icon name="remove" />)).toBe(
      'lucide lucide-trash lucide-trash-2 shrink-0 size-4.5',
    );
    expect(classOf(<Icon name="ok" />)).toBe('lucide lucide-check shrink-0 size-4.5');
    expect(classOf(<Icon name="subscription" />)).toBe(
      'lucide lucide-user-round lucide-user-2 shrink-0 size-4.5',
    );
    expect(classOf(<Icon name="key" />)).toBe('lucide lucide-key-round shrink-0 size-4.5');
    expect(classOf(<Icon name="connections" />)).toBe('lucide lucide-plug shrink-0 size-4.5');
    expect(classOf(<Icon name="appearance" />)).toBe('lucide lucide-palette shrink-0 size-4.5');
  });
});
