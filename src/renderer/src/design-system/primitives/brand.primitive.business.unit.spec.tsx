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
});
