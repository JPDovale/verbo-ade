import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Pair } from './pair.primitive';

describe('Pair', () => {
  test('[PAIR-BUS-U01] two blocks of the same width, one below the other without room', () => {
    const { container } = render(
      <Pair>
        <p>texto</p>
        <p>prévia</p>
      </Pair>,
    );
    expect(container.firstElementChild?.className).toBe('grid grid-cols-pair items-start gap-3');
    expect(container.firstElementChild?.children).toHaveLength(2);
  });
});
