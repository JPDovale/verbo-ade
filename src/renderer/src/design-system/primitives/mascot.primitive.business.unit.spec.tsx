import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Mascot } from './mascot.primitive';

const CLASSIC =
  'M32 11L39.9 24.1L54.8 27.6L44.8 39.2L46.1 54.4L32 48.5L17.9 54.4L19.2 39.2L9.2 27.6L24.1 24.1Z';
const GLASS =
  '<circle class="fill-mascot-ink opacity-10" cx="44" cy="48" r="24"></circle>' +
  '<ellipse class="fill-mascot-glint opacity-50" cx="24" cy="20" rx="13" ry="6" transform="rotate(-32 24 20)"></ellipse>' +
  '<circle class="fill-mascot-glint opacity-70" cx="40" cy="19" r="1.8"></circle>';
const FACE =
  '<g class="motion-safe:animate-glance"><g class="origin-center transform-fill motion-safe:animate-blink">' +
  '<ellipse class="fill-mascot-ink" cx="25" cy="32" rx="3.6" ry="5"></ellipse>' +
  '<ellipse class="fill-mascot-ink" cx="39" cy="32" rx="3.6" ry="5"></ellipse></g></g>';

/** As partes do mascote, na ordem em que são desenhadas. */
function partsOf(container: HTMLElement) {
  return Array.from(container.querySelector('svg')?.children ?? []);
}

describe('Mascot', () => {
  test('[MASCOT-BUS-U01] is a decorative little star without background, medium by default', () => {
    const { container } = render(<Mascot color="orange" shape="classic" />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('class')).toBe('shrink-0 overflow-visible size-10');
    expect(svg?.getAttribute('data-mascot')).toBe('classic');
    expect(svg?.getAttribute('viewBox')).toBe('0 0 64 64');
    expect(partsOf(container).map((part) => part.tagName)).toStrictEqual([
      'defs',
      'path',
      'g',
      'path',
      'g',
    ]);
  });

  test('[MASCOT-BUS-U02] the body takes the colour on fill and stroke, the stroke rounding the points', () => {
    const { container } = render(<Mascot color="orange" shape="classic" />);
    expect(partsOf(container)[1]?.outerHTML).toBe(
      `<path class="fill-mascot-orange stroke-mascot-orange" d="${CLASSIC}" stroke-linejoin="round" stroke-width="5"></path>`,
    );
  });

  test('[MASCOT-BUS-U03] glass: a shade below and a reflex above, cut to the body, and a light rim', () => {
    const { container } = render(<Mascot color="orange" shape="classic" />);
    const clip = container.querySelector('clipPath');
    expect(clip?.innerHTML).toBe(`<path d="${CLASSIC}"></path>`);
    expect(clip?.getAttribute('id')?.startsWith('mascot-')).toBe(true);
    expect(partsOf(container)[2]?.getAttribute('clip-path')).toBe(
      `url(#${clip?.getAttribute('id') ?? ''})`,
    );
    expect(partsOf(container)[2]?.innerHTML).toBe(GLASS);
    expect(partsOf(container)[3]?.outerHTML).toBe(
      `<path class="fill-none stroke-mascot-glint opacity-30" d="${CLASSIC}" stroke-linejoin="round" stroke-width="1.2"></path>`,
    );
  });

  test('[MASCOT-BUS-U04] only two big eyes, that blink and glance around, placed on the body', () => {
    const { container } = render(<Mascot color="orange" shape="classic" />);
    expect(partsOf(container)[4]?.outerHTML).toBe(`<g transform="translate(0 3)">${FACE}</g>`);
  });

  test('[MASCOT-BUS-U05] each mascot cuts its glass with its own id', () => {
    const { container } = render(
      <>
        <Mascot color="sky" shape="sun" />
        <Mascot color="sky" shape="sun" />
      </>,
    );
    const ids = Array.from(container.querySelectorAll('clipPath')).map((clip) => clip.id);
    expect(new Set(ids).size).toBe(2);
  });

  test('[MASCOT-BUS-U06] takes the colour and the size it is given; the floating one bobs slowly', () => {
    const { container } = render(<Mascot color="violet" floating shape="flower" size="large" />);
    expect(container.querySelector('svg')?.getAttribute('class')).toBe(
      'shrink-0 overflow-visible size-36 motion-safe:animate-float',
    );
    expect(partsOf(container)[1]?.getAttribute('class')).toBe(
      'fill-mascot-violet stroke-mascot-violet',
    );
    expect(partsOf(container)[4]?.getAttribute('transform')).toBe('translate(0 -1)');
  });
});
