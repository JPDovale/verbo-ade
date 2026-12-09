import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Stat } from './stat.primitive';

describe('Stat', () => {
  test('[BIGNUM-BUS-U01] a big number over its name, in a card', () => {
    const { container } = render(<Stat label="Esperando" value="2" />);
    const card = container.firstElementChild;
    expect(card?.textContent).toBe('2Esperando');
    expect(card?.firstElementChild?.className).toBe('text-2xl font-medium tabular-nums text-text');
  });

  test('[BIGNUM-BUS-U02] in the accent colour, for what runs now', () => {
    const { container } = render(<Stat accent label="Rodando" value="1" />);
    expect(container.firstElementChild?.firstElementChild?.className).toBe(
      'text-2xl font-medium tabular-nums text-accent',
    );
  });
});
