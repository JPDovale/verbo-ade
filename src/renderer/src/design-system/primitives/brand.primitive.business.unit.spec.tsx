import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Brand } from './brand.primitive';

/** O desenho que a Brand produz: o nome, a classe e o começo do traço. */
function markOf(brand: ReactElement) {
  const svg = render(brand).container.querySelector('svg');
  const path = svg?.querySelector('path');
  return {
    label: svg?.getAttribute('aria-label'),
    role: svg?.getAttribute('role'),
    viewBox: svg?.getAttribute('viewBox'),
    className: svg?.getAttribute('class'),
    fillRule: path?.getAttribute('fill-rule'),
    path: path?.getAttribute('d')?.slice(0, 24),
  };
}

describe('Brand', () => {
  test('[BRAND-BUS-U01] draws the mark of Claude Code in the medium size by default, in the colour of the text', () => {
    expect(markOf(<Brand name="claude-code" />)).toStrictEqual({
      label: 'Claude Code',
      role: 'img',
      viewBox: '0 0 24 24',
      className: 'shrink-0 fill-current text-text size-5',
      fillRule: 'evenodd',
      path: 'M4.709 15.955l4.72-2.647',
    });
  });

  test('[BRAND-BUS-U02] draws the mark of Codex', () => {
    expect(markOf(<Brand name="codex" />)).toStrictEqual({
      label: 'Codex',
      role: 'img',
      viewBox: '0 0 24 24',
      className: 'shrink-0 fill-current text-text size-5',
      fillRule: 'evenodd',
      path: 'M8.086.457a6.105 6.105 0',
    });
  });

  test('[BRAND-BUS-U03] takes the small or medium size of the theme', () => {
    expect(markOf(<Brand name="codex" size="small" />).className).toBe(
      'shrink-0 fill-current text-text size-4',
    );
    expect(markOf(<Brand name="codex" size="medium" />).className).toBe(
      'shrink-0 fill-current text-text size-5',
    );
  });

  test('[BRAND-BUS-U04] the large size is the size of the small mascot (a chat in the sidebar)', () => {
    const { container } = render(<Brand name="codex" size="large" />);
    expect(container.querySelector('svg')?.getAttribute('class')).toBe(
      'shrink-0 fill-current text-text size-7',
    );
  });

  test('[BRAND-BUS-U05] with a badge, the number of the account sits in the corner of the mark', () => {
    const { container } = render(<Brand badge="2" name="codex" size="small" />);
    const wrapper = container.firstElementChild;
    expect(wrapper?.className).toBe('relative flex shrink-0');
    expect(wrapper?.querySelector('svg')?.getAttribute('aria-label')).toBe('Codex');
    expect(wrapper?.lastElementChild?.textContent).toBe('2');
    expect(wrapper?.lastElementChild?.className).toBe(
      'absolute -right-1.5 -bottom-1.5 flex size-3.5 items-center justify-center rounded-full border border-canvas bg-accent font-mono text-micro font-semibold text-chrome tabular-nums',
    );
  });

  test('[BRAND-BUS-U06] draws the mark of GitHub too', () => {
    expect(markOf(<Brand name="github" size="small" />)).toStrictEqual({
      label: 'GitHub',
      role: 'img',
      viewBox: '0 0 24 24',
      className: 'shrink-0 fill-current text-text size-4',
      fillRule: 'evenodd',
      path: 'M12 .297c-6.63 0-12 5.37',
    });
  });
});
