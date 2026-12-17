import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Icon } from './icon.primitive';

/** A classe do desenho que o Icon produz. */
function classOf(icon: ReactElement): string | null | undefined {
  return render(icon).container.querySelector('svg')?.getAttribute('class');
}

describe('Icon', () => {
  test('[ICON-BUS-U01] draws the lucide icon in the medium size by default, decorative, with a thin stroke in the colour around it', () => {
    const svg = render(<Icon name="close" />).container.querySelector('svg');
    expect({
      viewBox: svg?.getAttribute('viewBox'),
      fill: svg?.getAttribute('fill'),
      stroke: svg?.getAttribute('stroke'),
      strokeWidth: svg?.getAttribute('stroke-width'),
      hidden: svg?.getAttribute('aria-hidden'),
      icon: svg?.getAttribute('data-icon'),
      className: svg?.getAttribute('class'),
    }).toStrictEqual({
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: '1.75',
      hidden: 'true',
      icon: 'close',
      className: 'lucide lucide-x shrink-0 size-5.5',
    });
  });

  test('[ICON-BUS-U02] takes the tiny, small or medium size of the theme', () => {
    expect(classOf(<Icon name="add" size="tiny" />)).toBe('lucide lucide-plus shrink-0 size-3.5');
    expect(classOf(<Icon name="add" size="small" />)).toBe('lucide lucide-plus shrink-0 size-4');
    expect(classOf(<Icon name="add" size="medium" />)).toBe('lucide lucide-plus shrink-0 size-5.5');
  });

  test('[ICON-BUS-U03] takes the inherited, faint, positive or accent tone', () => {
    expect(classOf(<Icon name="ok" tone="inherit" />)).toBe(
      'lucide lucide-check shrink-0 size-5.5',
    );
    expect(classOf(<Icon name="ok" tone="faint" />)).toBe(
      'lucide lucide-check shrink-0 size-5.5 text-faint',
    );
    expect(classOf(<Icon name="ok" tone="positive" />)).toBe(
      'lucide lucide-check shrink-0 size-5.5 text-positive',
    );
    expect(classOf(<Icon name="ok" tone="accent" />)).toBe(
      'lucide lucide-check shrink-0 size-5.5 text-accent',
    );
  });

  test('[ICON-BUS-U04] the loading icon spins, after the size and the tone', () => {
    expect(classOf(<Icon name="loading" />)).toBe(
      'lucide lucide-loader-circle lucide-loader-2 shrink-0 size-5.5 animate-spin',
    );
    expect(classOf(<Icon name="loading" size="small" tone="accent" />)).toBe(
      'lucide lucide-loader-circle lucide-loader-2 shrink-0 size-4 text-accent animate-spin',
    );
  });

  test('[ICON-BUS-U05] draws each icon of the app by what it means, each with its own drawing', () => {
    const names = [
      'agents',
      'settings',
      'minimize',
      'maximize',
      'restore',
      'close',
      'add',
      'login',
      'test',
      'remove',
      'ok',
      'subscription',
      'key',
      'loading',
      'connections',
      'appearance',
      'expand',
      'shuffle',
      'star',
      'rooms',
      'chats',
      'attach',
      'send',
      'stop',
      'terminal',
      'more',
      'browser',
      'back',
      'forward',
      'reload',
      'update',
      'finishRecording',
      'machines',
      'parent',
    ] as const;
    const drawn = names.map((name) => {
      const svg = render(<Icon name={name} />).container.querySelector('svg');
      return { icon: svg?.getAttribute('data-icon'), path: svg?.innerHTML };
    });
    expect(drawn.map((item) => item.icon)).toStrictEqual([...names]);
    expect(new Set(drawn.map((item) => item.path)).size).toBe(names.length);
  });
});
