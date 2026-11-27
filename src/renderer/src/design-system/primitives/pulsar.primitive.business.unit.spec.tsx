import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Pulsar } from './pulsar.primitive';

describe('Pulsar', () => {
  test('[PULSAR-BUS-U01] is a status named by the label: a pulsing core, two turning beams and an opening ring, only with motion allowed', () => {
    const { container } = render(<Pulsar label="Trabalhando…" />);
    const status = within(container).getByRole('status', { name: 'Trabalhando…' });
    expect(status.tagName).toBe('OUTPUT');
    expect(Array.from(status.children).map((part) => part.className)).toStrictEqual([
      'absolute inset-0.5 rounded-full border border-accent opacity-0 motion-safe:animate-pulsar-ring',
      'absolute flex w-5 items-center justify-between motion-safe:animate-pulsar-beam',
      'size-1.5 rounded-full bg-accent motion-safe:animate-pulsar-core',
    ]);
    expect(status.children[1]?.children).toHaveLength(2);
  });
});
