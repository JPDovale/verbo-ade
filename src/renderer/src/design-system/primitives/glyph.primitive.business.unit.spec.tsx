import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Glyph } from './glyph.primitive';

/** O desenho que a Glyph produz. */
function svgOf(container: HTMLElement) {
  return container.querySelector('svg');
}

describe('Glyph', () => {
  test('[GLYPH-BUS-U01] draws the Lucide icon of the name, decorative, medium and in the colour around by default', () => {
    const { container } = render(<Glyph name="git-pull-request" />);
    const svg = svgOf(container);
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('data-glyph')).toBe('git-pull-request');
    expect(svg?.getAttribute('class')?.endsWith(' shrink-0 size-5')).toBe(true);
    expect(svg?.getAttribute('class')).toBe('lucide lucide-git-pull-request shrink-0 size-5');
  });

  test('[GLYPH-BUS-U02] takes the colour of an agent and the sizes of the theme', () => {
    const { container } = render(<Glyph color="mint" name="rocket" size="large" />);
    expect(
      svgOf(container)?.getAttribute('class')?.endsWith(' shrink-0 text-mascot-mint size-18'),
    ).toBe(true);
  });

  test('[GLYPH-BUS-U03] a name that is not an icon draws the robot', () => {
    const { container } = render(<Glyph name="nao-existe" />);
    expect(svgOf(container)?.getAttribute('data-glyph')).toBe('nao-existe');
    expect(svgOf(container)?.getAttribute('class')).toBe('lucide lucide-bot shrink-0 size-5');
  });
});
