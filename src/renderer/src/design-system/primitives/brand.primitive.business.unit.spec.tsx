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
  test('[BRAND-BUS-U01] draws the mark of Claude Code in the medium size by default, inside an eclipse of its colour', () => {
    expect(markOf(<Brand name="claude-code" />)).toStrictEqual({
      label: 'Claude Code',
      role: 'img',
      viewBox: '0 0 64 64',
      className: 'shrink-0 overflow-visible text-mascot-coral size-6',
      fillRule: 'evenodd',
      path: 'M4.709 15.955l4.72-2.647',
    });
  });

  test('[BRAND-BUS-U02] draws the mark of Codex', () => {
    expect(markOf(<Brand name="codex" />)).toStrictEqual({
      label: 'Codex',
      role: 'img',
      viewBox: '0 0 64 64',
      className: 'shrink-0 overflow-visible text-mascot-indigo size-6',
      fillRule: 'evenodd',
      path: 'M8.086.457a6.105 6.105 0',
    });
  });

  test('[BRAND-BUS-U03] takes the small or medium size of the theme', () => {
    expect(markOf(<Brand name="codex" size="small" />).className).toBe(
      'shrink-0 overflow-visible text-mascot-indigo size-5',
    );
    expect(markOf(<Brand name="codex" size="medium" />).className).toBe(
      'shrink-0 overflow-visible text-mascot-indigo size-6',
    );
  });

  test('[BRAND-BUS-U04] the large size is the size of an agent mascot (a chat in the sidebar)', () => {
    const { container } = render(<Brand name="codex" size="large" />);
    expect(container.querySelector('svg')?.getAttribute('class')).toBe(
      'shrink-0 overflow-visible text-mascot-indigo size-10',
    );
  });

  test('[BRAND-BUS-U05] with a badge, the number of the account sits in the corner of the mark', () => {
    const { container } = render(<Brand badge="2" name="codex" size="small" />);
    const wrapper = container.firstElementChild;
    expect(wrapper?.className).toBe('relative flex shrink-0');
    expect(wrapper?.querySelector('svg')?.getAttribute('aria-label')).toBe('Codex');
    expect(wrapper?.lastElementChild?.textContent).toBe('2');
    expect(wrapper?.lastElementChild?.className).toBe(
      'absolute -right-1.5 -bottom-1.5 border border-canvas flex size-3.5 shrink-0 items-center justify-center rounded-full bg-accent font-mono text-micro font-medium text-chrome tabular-nums',
    );
  });

  test('[BRAND-BUS-U09] beside the mark, the number of the account sits in the line, inside the bounds (a button that clips does not cut it)', () => {
    const { container } = render(<Brand badge="2" badgeAt="beside" name="codex" size="small" />);
    const wrapper = container.firstElementChild;
    expect(wrapper?.className).toBe('flex shrink-0 items-center gap-0.5');
    expect(wrapper?.querySelector('svg')?.getAttribute('aria-label')).toBe('Codex');
    expect(wrapper?.lastElementChild?.textContent).toBe('2');
    expect(wrapper?.lastElementChild?.className).toBe(
      'flex size-3.5 shrink-0 items-center justify-center rounded-full bg-accent font-mono text-micro font-medium text-chrome tabular-nums',
    );
  });

  test('[BRAND-BUS-U06] draws the mark of GitHub too', () => {
    expect(markOf(<Brand name="github" size="small" />)).toStrictEqual({
      label: 'GitHub',
      role: 'img',
      viewBox: '0 0 64 64',
      className: 'shrink-0 overflow-visible text-mascot-glint size-5',
      fillRule: 'evenodd',
      path: 'M12 .297c-6.63 0-12 5.37',
    });
  });

  test('[BRAND-BUS-U07] the pack draws around the logo: by default a halo, a dark disc and the light', () => {
    const { container } = render(<Brand name="codex" />);
    expect(container.querySelector('circle[r="40"]')?.getAttribute('opacity')).toBe('0.5');
    expect(container.querySelector('circle.text-mascot-ink')?.getAttribute('r')).toBe('21');
    expect(container.querySelector('g[transform="rotate(-30 32 32)"]')?.tagName).toBe('g');
    expect(
      Array.from(container.querySelectorAll('path'), (path) => path.getAttribute('d')?.slice(0, 8)),
    ).toStrictEqual(['M8.086.4', 'M8.086.4']);
  });

  test('[BRAND-BUS-U08] in the header of a chat there is no halo', () => {
    const { container } = render(<Brand name="codex" size="mini" />);
    expect(container.querySelector('circle[r="40"]')).toBe(null);
    expect(container.querySelector('circle.text-mascot-ink')?.getAttribute('r')).toBe('21');
  });

  test('[BRAND-BUS-U10] a harness without a drawing here gets a circle, named by its id', () => {
    expect(markOf(<Brand name="gemini-cli" />)).toStrictEqual({
      label: 'gemini-cli',
      role: 'img',
      viewBox: '0 0 64 64',
      className: 'shrink-0 overflow-visible text-mascot-glint size-6',
      fillRule: 'evenodd',
      path: 'M12 2a10 10 0 100 20 10 ',
    });
  });
});
