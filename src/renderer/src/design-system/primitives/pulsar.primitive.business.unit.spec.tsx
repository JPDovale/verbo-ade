import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Pulsar } from './pulsar.primitive';

describe('Pulsar', () => {
  test('[PULSAR-BUS-U01] is a status named by the label: a flashing halo and core, and the beams with the field turning, only with motion allowed', () => {
    const { container } = render(<Pulsar label="Trabalhando…" />);
    const status = within(container).getByRole('status', { name: 'Trabalhando…' });
    expect(status.tagName).toBe('OUTPUT');
    const star = status.querySelector('svg');
    expect(Array.from(star?.children ?? [], (part) => part.getAttribute('class'))).toStrictEqual([
      null,
      'origin-center transform-fill motion-safe:animate-pulsar-flash',
      'origin-center transform-fill motion-safe:animate-pulsar-spin',
      null,
      'origin-center transform-fill text-mascot-glint motion-safe:animate-pulsar-flash',
    ]);
    expect(star?.querySelectorAll('path')).toHaveLength(2);
    expect(star?.querySelectorAll('ellipse')).toHaveLength(2);
  });

  test('[PULSAR-BUS-U02] two stars on the same screen do not share their gradients', () => {
    const { container } = render(
      <>
        <Pulsar label="a" />
        <Pulsar label="b" />
      </>,
    );
    const ids = Array.from(container.querySelectorAll('radialGradient'), (one) => one.id);
    expect(new Set(ids).size).toBe(2);
  });
});
