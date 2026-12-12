import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Avatar } from './avatar.primitive';

/** O rosto desenhado. */
function faceOf(container: HTMLElement) {
  return container.querySelector('[data-avatar]');
}

/** As classes do movimento dos olhos: as de cada camada animada, de fora para dentro. */
function motionOf(container: HTMLElement) {
  return Array.from(container.querySelectorAll('svg g[class]'), (layer) =>
    layer.getAttribute('class'),
  );
}

/** Cada classe de animação dos olhos, de fora para dentro. */
function animationsOf(container: HTMLElement) {
  return motionOf(container)
    .join(' ')
    .split(' ')
    .filter((name) => name.includes('animate-'));
}

/** A camada de fora dos olhos: o rosto e o olhar, trabalhando; a curiosidade, perguntando. */
function outerLayerOf(seed: string, state: 'working' | 'asking') {
  return motionOf(render(<Avatar color="sky" seed={seed} state={state} />).container)[0];
}

/** A camada do meio dos olhos de um agente que trabalha: a concentração. */
function focusOf(seed: string) {
  return motionOf(render(<Avatar color="sky" seed={seed} state="working" />).container)[1];
}

/** O jeito de trabalhar de um agente: a animação de cada camada (rosto, concentração e piscada). */
function workOf(seed: string) {
  return animationsOf(render(<Avatar color="sky" seed={seed} state="working" />).container).join(
    ' ',
  );
}

/** Os raios (a largura e a altura) do oval de onde sai o contorno de cada olho que trabalha. */
function ovalsOf(container: HTMLElement) {
  return Array.from(container.querySelectorAll('svg path'), (eye) =>
    eye.getAttribute('d')?.split('A')[1]?.split(' ').slice(0, 2),
  );
}

/** Os raios (a largura e a altura) de cada olho que pergunta. */
function ellipsesOf(container: HTMLElement) {
  return Array.from(container.querySelectorAll('svg ellipse'), (eye) => [
    eye.getAttribute('rx'),
    eye.getAttribute('ry'),
  ]);
}

describe('Avatar', () => {
  test('[AVATAR-BUS-U01] idle, it is the icon of the agent in its colour, decorative, medium by default', () => {
    const { container } = render(<Avatar color="orange" icon="rocket" />);
    const face = faceOf(container);
    expect(face?.getAttribute('aria-hidden')).toBe('true');
    expect(face?.getAttribute('class')).toBe(
      'relative flex shrink-0 items-center justify-center bg-surface size-10 rounded-xl ring-1 ring-line-strong text-mascot-orange',
    );
    expect(face?.getAttribute('data-avatar')).toBe('rocket');
    expect(face?.getAttribute('data-state')).toBe('idle');
    expect(face?.querySelector('[data-glyph]')?.getAttribute('data-glyph')).toBe('rocket');
    expect(face?.querySelector('ellipse')).toBe(null);
  });

  test('[AVATAR-BUS-U02] without an icon, the robot', () => {
    const { container } = render(<Avatar color="sky" />);
    expect(faceOf(container)?.getAttribute('data-avatar')).toBe('bot');
    expect(container.querySelector('[data-glyph]')?.getAttribute('data-glyph')).toBe('bot');
  });

  test('[AVATAR-BUS-U03] working, the icon gives way to two half-lidded eyes that study the work with the whole face, focus and blink', () => {
    const { container } = render(
      <Avatar color="sky" icon="rocket" seed="procyon" state="working" />,
    );
    expect(container.querySelector('[data-glyph]')).toBe(null);
    expect(
      Array.from(container.querySelectorAll('svg path'), (eye) => eye.getAttribute('d')),
    ).toStrictEqual(['M8.15 11.8A2.6 4 0 1 0 13 12.4Z', 'M19.85 11.8A2.6 4 0 1 1 15 12.4Z']);
    expect(container.querySelector('ellipse')).toBe(null);
    expect(motionOf(container)).toStrictEqual([
      'origin-center transform-fill motion-safe:animate-eyes-study-b3',
      'origin-center transform-fill motion-safe:animate-eyes-focus-b',
      'origin-center transform-fill motion-safe:animate-blink-a',
    ]);
    expect(container.querySelectorAll('svg g[class*="animate-"]').length).toBe(3);
    expect(container.querySelectorAll('svg g').length).toBe(3);
    expect(faceOf(container)?.getAttribute('class')).toBe(
      'relative flex shrink-0 items-center justify-center bg-surface size-10 rounded-xl ring-1 ring-line-strong text-mascot-sky',
    );
  });

  test('[AVATAR-BUS-U04] asking, the eyes tilt, look curious and blink in the way of the agent, and the accent ring calls the person', () => {
    const { container } = render(
      <Avatar color="sky" icon="rocket" seed="vega" size="small" state="asking" />,
    );
    expect(container.querySelector('[data-glyph]')).toBe(null);
    expect(container.querySelector('svg > g')?.getAttribute('transform')).toBe('rotate(-14 14 14)');
    expect(container.querySelector('svg > g')?.getAttribute('class')).toBe(null);
    expect(motionOf(container)).toStrictEqual([
      'origin-center transform-fill motion-safe:animate-eyes-curious-b5',
      'origin-center transform-fill motion-safe:animate-blink-a',
    ]);
    expect(faceOf(container)?.getAttribute('class')).toBe(
      'relative flex shrink-0 items-center justify-center bg-surface size-7 rounded-lg ring-2 ring-accent text-mascot-sky',
    );
    const again = render(<Avatar color="sky" icon="rocket" seed="vega" state="asking" />);
    expect(motionOf(again.container)).toStrictEqual(motionOf(container));
  });

  test('[AVATAR-BUS-U05] done and not seen yet, the icon with a green dot in the corner', () => {
    const { container } = render(<Avatar color="lime" icon="bug" state="done" />);
    expect(container.querySelector('[data-glyph]')?.getAttribute('data-glyph')).toBe('bug');
    expect(faceOf(container)?.lastElementChild?.getAttribute('class')).toBe(
      'absolute -right-0.5 -bottom-0.5 rounded-full border-canvas bg-positive size-2.5 border-2',
    );
  });

  test('[AVATAR-BUS-U06] sleeping, the icon fades; in front, it floats; small in a room mark', () => {
    const sleeping = render(<Avatar color="lime" icon="bug" state="sleeping" />);
    expect(faceOf(sleeping.container)?.getAttribute('class')?.endsWith(' opacity-50')).toBe(true);
    const large = render(<Avatar color="lime" floating icon="bug" size="large" />);
    expect(faceOf(large.container)?.getAttribute('class')).toBe(
      'relative flex shrink-0 items-center justify-center bg-surface size-36 rounded-4xl ring-1 ring-line-strong text-mascot-lime motion-safe:animate-float',
    );
    const mini = render(<Avatar color="lime" icon="bug" size="mini" state="asking" />);
    expect(faceOf(mini.container)?.getAttribute('class')).toBe(
      'relative flex shrink-0 items-center justify-center bg-surface size-5 rounded-md ring-1 ring-accent text-mascot-lime',
    );
  });

  test('[AVATAR-BUS-U07] two agents move their eyes out of step, working and asking', () => {
    const vega = render(<Avatar color="sky" seed="vega" state="working" />);
    expect(motionOf(vega.container)).toStrictEqual([
      'origin-center transform-fill motion-safe:animate-eyes-study-d2',
      'origin-center transform-fill motion-safe:animate-eyes-focus-b',
      'origin-center transform-fill motion-safe:animate-blink-b',
    ]);
    const rigel = render(<Avatar color="sky" seed="rigel" state="working" />);
    expect(motionOf(rigel.container)).toStrictEqual([
      'origin-center transform-fill motion-safe:animate-eyes-study-b4',
      'origin-center transform-fill motion-safe:animate-eyes-focus-b',
      'origin-center transform-fill motion-safe:animate-blink-d',
    ]);
    const vegaAsking = render(<Avatar color="sky" seed="vega" state="asking" />);
    expect(motionOf(vegaAsking.container)).toStrictEqual([
      'origin-center transform-fill motion-safe:animate-eyes-curious-b5',
      'origin-center transform-fill motion-safe:animate-blink-a',
    ]);
    const rigelAsking = render(<Avatar color="sky" seed="rigel" state="asking" />);
    expect(motionOf(rigelAsking.container)).toStrictEqual([
      'origin-center transform-fill motion-safe:animate-eyes-curious-b3',
      'origin-center transform-fill motion-safe:animate-blink-a',
    ]);
  });

  test('[AVATAR-BUS-U08] without a seed, the way of moving comes from the icon and the colour, the same on every render', () => {
    const first = render(<Avatar color="sky" state="working" />);
    expect(motionOf(first.container)).toStrictEqual([
      'origin-center transform-fill motion-safe:animate-eyes-study-d3',
      'origin-center transform-fill motion-safe:animate-eyes-focus-c',
      'origin-center transform-fill motion-safe:animate-blink-c',
    ]);
    const again = render(<Avatar color="sky" state="working" />);
    expect(motionOf(again.container)).toStrictEqual(motionOf(first.container));
    const seeded = render(<Avatar color="sky" seed="bot sky" state="working" />);
    expect(motionOf(seeded.container)).toStrictEqual(motionOf(first.container));
  });

  test('[AVATAR-BUS-U09] every animation of the eyes only runs for whoever did not ask for less motion', () => {
    const working = render(<Avatar color="sky" seed="antares" state="working" />);
    expect(animationsOf(working.container)).toStrictEqual([
      'motion-safe:animate-eyes-study-b3',
      'motion-safe:animate-eyes-focus-c',
      'motion-safe:animate-blink-a',
    ]);
    const asking = render(<Avatar color="sky" seed="antares" state="asking" />);
    expect(animationsOf(asking.container)).toStrictEqual([
      'motion-safe:animate-eyes-curious-c2',
      'motion-safe:animate-blink-d',
    ]);
  });

  test('[AVATAR-BUS-U10] done or sleeping, there are no eyes and nothing moves', () => {
    const done = render(<Avatar color="lime" icon="bug" seed="vega" state="done" />);
    expect(done.container.querySelector('ellipse')).toBe(null);
    expect(motionOf(done.container)).toStrictEqual([]);
    const sleeping = render(<Avatar color="lime" icon="bug" seed="vega" state="sleeping" />);
    expect(sleeping.container.querySelector('ellipse')).toBe(null);
    expect(motionOf(sleeping.container)).toStrictEqual([]);
  });

  test('[AVATAR-BUS-U11] working, the agents of the factory each read, think and find in a phase of their own', () => {
    const gazes = [
      outerLayerOf('vega', 'working'),
      outerLayerOf('rigel', 'working'),
      outerLayerOf('altair', 'working'),
      outerLayerOf('deneb', 'working'),
      outerLayerOf('spica', 'working'),
      outerLayerOf('polaris', 'working'),
    ];
    expect(gazes).toStrictEqual([
      'origin-center transform-fill motion-safe:animate-eyes-study-d2',
      'origin-center transform-fill motion-safe:animate-eyes-study-b4',
      'origin-center transform-fill motion-safe:animate-eyes-study-c3',
      'origin-center transform-fill motion-safe:animate-eyes-study-b3',
      'origin-center transform-fill motion-safe:animate-eyes-study-d1',
      'origin-center transform-fill motion-safe:animate-eyes-study-a2',
    ]);
    expect(new Set(gazes).size).toBe(6);
  });

  test('[AVATAR-BUS-U12] asking, the agents of the factory each sway and hop in a phase of their own', () => {
    const curiosities = [
      outerLayerOf('vega', 'asking'),
      outerLayerOf('rigel', 'asking'),
      outerLayerOf('altair', 'asking'),
      outerLayerOf('deneb', 'asking'),
      outerLayerOf('spica', 'asking'),
      outerLayerOf('polaris', 'asking'),
    ];
    expect(curiosities).toStrictEqual([
      'origin-center transform-fill motion-safe:animate-eyes-curious-b5',
      'origin-center transform-fill motion-safe:animate-eyes-curious-b3',
      'origin-center transform-fill motion-safe:animate-eyes-curious-a4',
      'origin-center transform-fill motion-safe:animate-eyes-curious-a2',
      'origin-center transform-fill motion-safe:animate-eyes-curious-c4',
      'origin-center transform-fill motion-safe:animate-eyes-curious-c1',
    ]);
    expect(new Set(curiosities).size).toBe(6);
  });

  test('[AVATAR-BUS-U13] working, the agents of the factory do not all focus alike, and each studies, focuses and blinks in a way of their own', () => {
    const focuses = [
      focusOf('vega'),
      focusOf('rigel'),
      focusOf('altair'),
      focusOf('deneb'),
      focusOf('spica'),
      focusOf('polaris'),
    ];
    expect(focuses).toStrictEqual([
      'origin-center transform-fill motion-safe:animate-eyes-focus-b',
      'origin-center transform-fill motion-safe:animate-eyes-focus-b',
      'origin-center transform-fill motion-safe:animate-eyes-focus-a',
      'origin-center transform-fill motion-safe:animate-eyes-focus-a',
      'origin-center transform-fill motion-safe:animate-eyes-focus-c',
      'origin-center transform-fill motion-safe:animate-eyes-focus-c',
    ]);
    expect(new Set(focuses).size).toBe(3);
    const ways = [
      workOf('vega'),
      workOf('rigel'),
      workOf('altair'),
      workOf('deneb'),
      workOf('spica'),
      workOf('polaris'),
    ];
    expect(ways).toStrictEqual([
      'motion-safe:animate-eyes-study-d2 motion-safe:animate-eyes-focus-b motion-safe:animate-blink-b',
      'motion-safe:animate-eyes-study-b4 motion-safe:animate-eyes-focus-b motion-safe:animate-blink-d',
      'motion-safe:animate-eyes-study-c3 motion-safe:animate-eyes-focus-a motion-safe:animate-blink-b',
      'motion-safe:animate-eyes-study-b3 motion-safe:animate-eyes-focus-a motion-safe:animate-blink-b',
      'motion-safe:animate-eyes-study-d1 motion-safe:animate-eyes-focus-c motion-safe:animate-blink-b',
      'motion-safe:animate-eyes-study-a2 motion-safe:animate-eyes-focus-c motion-safe:animate-blink-c',
    ]);
    expect(new Set(ways).size).toBe(6);
  });

  test('[AVATAR-BUS-U14] working and asking, it is the same character: two eyes cut from the same ovals (2.6 wide, 4 tall), in the colour of the agent', () => {
    const working = render(<Avatar color="sky" seed="vega" state="working" />);
    const asking = render(<Avatar color="sky" seed="vega" state="asking" />);
    expect(ovalsOf(working.container)).toStrictEqual([
      ['2.6', '4'],
      ['2.6', '4'],
    ]);
    expect(ellipsesOf(asking.container)).toStrictEqual([
      ['2.6', '4'],
      ['2.6', '4'],
    ]);
    expect(working.container.querySelector('svg')?.getAttribute('fill')).toBe('currentColor');
    expect(asking.container.querySelector('svg')?.getAttribute('fill')).toBe('currentColor');
    expect(working.container.querySelector('svg [fill]')).toBe(null);
    expect(asking.container.querySelector('svg [fill]')).toBe(null);
  });
});
