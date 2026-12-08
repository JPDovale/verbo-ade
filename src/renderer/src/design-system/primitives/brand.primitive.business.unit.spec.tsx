import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Brand } from './brand.primitive';

/** Um atributo de um elemento que pode não estar lá. */
function attributeOf(element: Element | null | undefined, name: string): string | null | undefined {
  return element?.getAttribute(name);
}

/** O desenho que a Brand produz: o nome, a classe, o começo do traço e o quadro. */
function markOf(brand: ReactElement) {
  const svg = render(brand).container.querySelector('svg');
  const path = svg?.querySelector('path');
  return {
    label: attributeOf(svg, 'aria-label'),
    role: attributeOf(svg, 'role'),
    viewBox: attributeOf(svg, 'viewBox'),
    className: attributeOf(svg, 'class'),
    fillRule: attributeOf(path, 'fill-rule'),
    path: attributeOf(path, 'd')?.slice(0, 24),
    frame: attributeOf(svg?.querySelector('rect'), 'class'),
  };
}

describe('Brand', () => {
  test('[BRAND-BUS-U01] draws the mark of Claude Code in the medium size by default, in its colour inside the frame of the agent faces', () => {
    expect(markOf(<Brand name="claude-code" />)).toStrictEqual({
      label: 'Claude Code',
      role: 'img',
      viewBox: '0 0 32 32',
      className: 'shrink-0 overflow-visible text-mascot-coral size-7',
      fillRule: 'evenodd',
      path: 'M4.709 15.955l4.72-2.647',
      frame: 'fill-surface stroke-line-strong',
    });
  });

  test('[BRAND-BUS-U02] draws the mark of Codex', () => {
    expect(markOf(<Brand name="codex" />)).toStrictEqual({
      label: 'Codex',
      role: 'img',
      viewBox: '0 0 32 32',
      className: 'shrink-0 overflow-visible text-mascot-indigo size-7',
      fillRule: 'evenodd',
      path: 'M8.086.457a6.105 6.105 0',
      frame: 'fill-surface stroke-line-strong',
    });
  });

  test('[BRAND-BUS-U03] takes the small or medium size of the theme', () => {
    expect(markOf(<Brand name="codex" size="small" />).className).toBe(
      'shrink-0 overflow-visible text-mascot-indigo size-5',
    );
    expect(markOf(<Brand name="codex" size="medium" />).className).toBe(
      'shrink-0 overflow-visible text-mascot-indigo size-7',
    );
  });

  test('[BRAND-BUS-U04] the large size is the size of an agent face in a tall line', () => {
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
      viewBox: '0 0 32 32',
      className: 'shrink-0 overflow-visible text-mascot-glint size-5',
      fillRule: 'evenodd',
      path: 'M12 .297c-6.63 0-12 5.37',
      frame: 'fill-surface stroke-line-strong',
    });
  });

  test('[BRAND-BUS-U10] an id with no mark (one an adapter declares) draws nothing', () => {
    expect(render(<Brand name="gitea" />).container.innerHTML).toBe('');
  });

  test('[BRAND-BUS-U07] the frame is the square of the agent faces: rounded, with a line of one pixel, the logo once in the middle', () => {
    const { container } = render(<Brand name="codex" />);
    const frame = container.querySelector('rect');
    expect(
      ['width', 'height', 'rx', 'stroke-width', 'vector-effect'].map((name) =>
        frame?.getAttribute(name),
      ),
    ).toStrictEqual(['32', '32', '9.6', '1', 'non-scaling-stroke']);
    expect(container.querySelector('circle')).toBe(null);
    expect(
      Array.from(container.querySelectorAll('path'), (path) => path.getAttribute('transform')),
    ).toStrictEqual(['translate(7.2 7.2) scale(0.733)']);
  });

  test('[BRAND-BUS-U08] in the header of a chat the frame is the same, only smaller', () => {
    const { container } = render(<Brand name="codex" size="mini" />);
    expect(container.querySelector('svg')?.getAttribute('class')).toBe(
      'shrink-0 overflow-visible text-mascot-indigo size-5',
    );
    expect(container.querySelector('rect')?.getAttribute('class')).toBe(
      'fill-surface stroke-line-strong',
    );
  });
});
