import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Icon } from './icon.primitive';

/** A classe do desenho que o Icon produz. */
function classOf(icon: ReactElement): string | null | undefined {
  return render(icon).container.querySelector('svg')?.getAttribute('class');
}

describe('Icon', () => {
  test('[ICON-BUS-U01] draws the lucide icon in the medium size by default, decorative and with a thin stroke', () => {
    const { container } = render(<Icon name="close" />);
    expect(container.innerHTML).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-x size-5" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>',
    );
  });

  test('[ICON-BUS-U02] takes the small or medium size of the theme', () => {
    expect(classOf(<Icon name="add" size="small" />)).toBe('lucide lucide-plus size-3.5');
    expect(classOf(<Icon name="add" size="medium" />)).toBe('lucide lucide-plus size-5');
  });

  test('[ICON-BUS-U03] draws each icon of the app by what it means', () => {
    expect(classOf(<Icon name="agents" />)).toBe('lucide lucide-bot size-5');
    expect(classOf(<Icon name="settings" />)).toBe('lucide lucide-settings size-5');
    expect(classOf(<Icon name="minimize" />)).toBe('lucide lucide-minus size-5');
    expect(classOf(<Icon name="maximize" />)).toBe('lucide lucide-square size-5');
    expect(classOf(<Icon name="restore" />)).toBe('lucide lucide-copy size-5');
    expect(classOf(<Icon name="close" />)).toBe('lucide lucide-x size-5');
    expect(classOf(<Icon name="add" />)).toBe('lucide lucide-plus size-5');
    expect(classOf(<Icon name="login" />)).toBe('lucide lucide-log-in size-5');
    expect(classOf(<Icon name="refresh" />)).toBe('lucide lucide-refresh-cw size-5');
    expect(classOf(<Icon name="test" />)).toBe('lucide lucide-play size-5');
    expect(classOf(<Icon name="remove" />)).toBe('lucide lucide-trash lucide-trash-2 size-5');
    expect(classOf(<Icon name="ok" />)).toBe(
      'lucide lucide-circle-check lucide-check-circle-2 size-5',
    );
    expect(classOf(<Icon name="error" />)).toBe('lucide lucide-circle-x lucide-x-circle size-5');
  });
});
