import { fireEvent, render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Mascot } from './mascot.primitive';

/** O desenho tirado do pacote. */
function artOf(container: HTMLElement) {
  return container.querySelector('svg > g');
}

/** Os olhos abertos (cada um são duas elipses: a cor e o clarão por cima). */
function eyesOf(container: HTMLElement) {
  return Array.from(container.querySelectorAll('[data-follow] ellipse'));
}

/** A luz da borda do disco. */
function lightOf(container: HTMLElement) {
  return container.querySelector('circle[stroke-width="7"]')?.parentElement;
}

/** A classe do movimento em volta de um elemento. */
function motionOf(element: Element | null | undefined, name: string) {
  return element?.closest(`[class*="${name}"]`)?.getAttribute('class');
}

function classesOf(container: HTMLElement, selector: string) {
  return Array.from(container.querySelectorAll(selector), (node) => node.getAttribute('class'));
}

describe('Mascot', () => {
  test('[MASCOT-BUS-U01] is a decorative eclipse without background, medium and idle by default', () => {
    const { container } = render(<Mascot color="orange" shape="classic" />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('class')).toBe('shrink-0 overflow-visible text-mascot-orange size-10');
    expect(svg?.getAttribute('data-mascot')).toBe('classic');
    expect(svg?.getAttribute('viewBox')).toBe('0 0 64 64');
    expect(Array.from(svg?.children ?? [], (part) => part.tagName)).toStrictEqual(['g']);
    expect(svg?.getAttribute('data-state')).toBe('idle');
    expect(artOf(container)?.getAttribute('class')).toBe('transition-all');
  });

  test('[MASCOT-BUS-U02] the disc is dark and only its rim and light take the colour', () => {
    const { container } = render(<Mascot color="orange" shape="classic" />);
    expect(container.querySelector('circle.text-mascot-ink')?.outerHTML).toBe(
      '<circle cx="32" cy="32" r="21" fill="currentColor" class="text-mascot-ink"></circle>',
    );
    expect(container.querySelector('circle[stroke-width="1.4"]')?.getAttribute('stroke')).toBe(
      'currentColor',
    );
  });

  test('[MASCOT-BUS-U03] the glow: a halo behind, gradients in its own colour and a light on the rim', () => {
    const { container } = render(<Mascot color="orange" seed="a" shape="classic" />);
    const ids = Array.from(container.querySelectorAll('defs > *'), (node) => node.id);
    const prefix = ids[0]?.replace('halo', '') ?? '';
    expect(prefix.startsWith('pack-')).toBe(true);
    expect(ids).toStrictEqual(['halo', 'tint', 'glow', 'rim'].map((id) => `${prefix}${id}`));
    expect(motionOf(container.querySelector('circle[r="40"]'), 'mascot-halo')).toBe(
      'origin-center motion-safe:animate-mascot-halo',
    );
    expect(container.querySelector('circle[r="40"]')?.getAttribute('fill')).toBe(
      `url(#${prefix}halo)`,
    );
    expect(lightOf(container)?.getAttribute('stroke')).toBe(`url(#${prefix}rim)`);
    expect(motionOf(lightOf(container), 'lean')).toBe('origin-center motion-safe:animate-lean-b');
    expect(container.querySelector('linearGradient > stop')?.getAttribute('class')).toBe(
      'text-mascot-glint',
    );
  });

  test('[MASCOT-BUS-U04] only two eyes of light, that blink and glance around', () => {
    const { container } = render(<Mascot color="orange" seed="a" shape="classic" />);
    expect(
      eyesOf(container)
        .slice(0, 2)
        .map((eye) => [eye.getAttribute('cx'), eye.getAttribute('rx'), eye.getAttribute('ry')]),
    ).toStrictEqual([
      ['26.2', '2.6', '5'],
      ['37.8', '2.6', '5'],
    ]);
    expect(motionOf(eyesOf(container)[0], 'blink')).toBe(
      'origin-center transform-fill motion-safe:animate-blink-d',
    );
    expect(motionOf(eyesOf(container)[0], 'glance')).toBe('motion-safe:animate-glance-b');
  });

  test('[MASCOT-BUS-U05] each mascot paints with its own gradients', () => {
    const { container } = render(
      <>
        <Mascot color="sky" shape="sun" />
        <Mascot color="sky" shape="sun" />
      </>,
    );
    const ids = Array.from(container.querySelectorAll('linearGradient'), (rim) => rim.id);
    expect(new Set(ids).size).toBe(2);
  });

  test('[MASCOT-BUS-U06] takes the colour and the size it is given; the floating one bobs slowly', () => {
    const { container } = render(<Mascot color="violet" floating shape="flower" size="large" />);
    expect(container.querySelector('svg')?.getAttribute('class')).toBe(
      'shrink-0 overflow-visible text-mascot-violet size-36 motion-safe:animate-float',
    );
    const moon = container.querySelector('circle[cx="63"]');
    expect(motionOf(moon, 'orbit')).toBe('motion-safe:animate-mascot-orbit');
    expect(moon?.closest('[class*="drift"]')).toBe(null);
  });

  test('[MASCOT-BUS-U07] each shape is its own crown of light, drifting slowly', () => {
    const { container } = render(
      <>
        <Mascot color="sky" shape="pointy" />
        <Mascot color="sky" shape="hexa" />
      </>,
    );
    expect([
      container.querySelector('path[stroke-width="1.6"]')?.getAttribute('d'),
      container.querySelector('circle[r="27"]')?.getAttribute('stroke-dasharray'),
    ]).toStrictEqual(['M32 9L32 -4M55 32L68 32M32 55L32 68M9 32L-4 32', '18.3 10']);
    expect(classesOf(container, '[class*="drift"]')).toStrictEqual([
      'origin-center motion-safe:animate-mascot-drift',
      'origin-center motion-safe:animate-mascot-drift',
    ]);
  });

  test('[MASCOT-BUS-U08] the same seed keeps the same manner; another one moves differently', () => {
    const { container } = render(
      <>
        <Mascot color="sky" seed="a" shape="sun" />
        <Mascot color="sky" seed="a" shape="sun" />
        <Mascot color="sky" seed="p" shape="sun" />
      </>,
    );
    expect(classesOf(container, '[class*="animate-blink"]')).toStrictEqual([
      'origin-center transform-fill motion-safe:animate-blink-d',
      'origin-center transform-fill motion-safe:animate-blink-d',
      'origin-center transform-fill motion-safe:animate-blink-a',
    ]);
  });

  test('[MASCOT-BUS-U09] working spins the light and scans with narrowed eyes', () => {
    const { container } = render(<Mascot color="sky" shape="classic" state="working" />);
    expect(motionOf(lightOf(container), 'spin')).toBe(
      'origin-center motion-safe:animate-mascot-spin',
    );
    expect(eyesOf(container)[0]?.closest('[transform*="0.7"]')?.getAttribute('transform')).toBe(
      'translate(32 32) scale(1 0.7) translate(-32 -32)',
    );
    expect(classesOf(container, '[class*="animate-mascot-scan"]')).toStrictEqual([
      'motion-safe:animate-mascot-scan',
    ]);
  });

  test('[MASCOT-BUS-U10] asking opens the eyes wide and sends waves', () => {
    const { container } = render(<Mascot color="sky" shape="classic" state="asking" />);
    expect(motionOf(container.querySelector('circle[stroke-width="1.5"]'), 'ping')).toBe(
      'origin-center opacity-0 motion-safe:animate-mascot-ping',
    );
    expect(eyesOf(container)[0]?.closest('[transform*="1.2"]')?.getAttribute('transform')).toBe(
      'translate(32 31) scale(1.2) translate(-32 -32)',
    );
  });

  test('[MASCOT-BUS-U11] done closes the ring and smiles with the eyes', () => {
    const { container } = render(<Mascot color="sky" seed="a" shape="classic" state="done" />);
    expect(lightOf(container)?.getAttribute('stroke')).toBe('currentColor');
    expect(eyesOf(container).length).toBe(0);
    expect(container.querySelector('[data-follow] path')?.getAttribute('d')).toBe(
      'M22.7 34q3.5 -5.5 7 0M34.3 34q3.5 -5.5 7 0',
    );
    expect(motionOf(container.querySelector('circle[stroke-width="1.5"]'), 'burst')).toBe(
      'origin-center opacity-0 motion-safe:animate-mascot-burst',
    );
  });

  test('[MASCOT-BUS-U12] sleeping shuts the eyes and leaves a still, dim sliver of light below', () => {
    const { container } = render(<Mascot color="sky" shape="classic" state="sleeping" />);
    expect(lightOf(container)?.getAttribute('opacity')).toBe('0.5');
    expect(lightOf(container)?.getAttribute('transform')).toBe('rotate(150 32 32)');
    expect(
      container.querySelector('circle[r="40"]')?.closest('[opacity]')?.getAttribute('opacity'),
    ).toBe('0.2');
    expect(eyesOf(container).length).toBe(0);
    expect(container.querySelector('circle[stroke-width="1.5"]')).toBe(null);
  });

  test('[MASCOT-BUS-U13] in the mark of a room there is no halo', () => {
    const { container } = render(<Mascot color="sky" shape="classic" size="mini" />);
    expect(container.querySelector('circle[r="40"]')).toBe(null);
  });

  test('[MASCOT-BUS-U14] the eyes follow a cursor nearby and come back when it goes away', () => {
    const { container } = render(<Mascot color="sky" shape="classic" />);
    const face = container.querySelector<SVGElement>('[data-follow]');
    fireEvent.mouseMove(window, { clientX: 100, clientY: 0 });
    expect(face?.style.translate).toBe('3.5px 0.0px');
    fireEvent.mouseMove(window, { clientX: 900, clientY: 0 });
    expect(face?.style.translate).toBe('');
  });

  test('[MASCOT-BUS-U15] a sleeping mascot ignores the cursor', () => {
    const { container } = render(<Mascot color="sky" shape="classic" state="sleeping" />);
    fireEvent.mouseMove(window, { clientX: 100, clientY: 0 });
    expect(container.querySelector<SVGElement>('[data-follow]')?.style.translate).toBe('');
  });
});
