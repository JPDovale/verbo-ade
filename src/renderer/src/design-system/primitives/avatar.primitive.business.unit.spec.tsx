import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Avatar } from './avatar.primitive';

/** O rosto desenhado. */
function faceOf(container: HTMLElement) {
  return container.querySelector('[data-avatar]');
}

/** As classes do movimento dos olhos (o grupo que pisca ou vai e vem). */
function motionOf(container: HTMLElement) {
  return container.querySelector('svg g[class]')?.getAttribute('class');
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

  test('[AVATAR-BUS-U03] working, the icon gives way to two narrow eyes going back and forth', () => {
    const { container } = render(<Avatar color="sky" icon="rocket" state="working" />);
    expect(container.querySelector('[data-glyph]')).toBe(null);
    expect(
      Array.from(container.querySelectorAll('ellipse'), (eye) => eye.getAttribute('ry')),
    ).toStrictEqual(['1.8', '1.8']);
    expect(motionOf(container)).toBe('motion-safe:animate-eyes-scan');
    expect(faceOf(container)?.getAttribute('class')).toBe(
      'relative flex shrink-0 items-center justify-center bg-surface size-10 rounded-xl ring-1 ring-line-strong text-mascot-sky',
    );
  });

  test('[AVATAR-BUS-U04] asking, the eyes tilt and blink in the way of the agent, and the accent ring calls the person', () => {
    const { container } = render(
      <Avatar color="sky" icon="rocket" seed="vega" size="small" state="asking" />,
    );
    expect(container.querySelector('[data-glyph]')).toBe(null);
    expect(container.querySelector('svg > g')?.getAttribute('transform')).toBe('rotate(-14 14 14)');
    expect(motionOf(container)).toBe('origin-center transform-fill motion-safe:animate-blink-a');
    expect(faceOf(container)?.getAttribute('class')).toBe(
      'relative flex shrink-0 items-center justify-center bg-surface size-7 rounded-lg ring-2 ring-accent text-mascot-sky',
    );
    const again = render(<Avatar color="sky" icon="rocket" seed="vega" state="asking" />);
    expect(motionOf(again.container)).toBe(motionOf(container));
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
});
