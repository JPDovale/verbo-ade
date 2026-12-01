import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Gauge } from './gauge.primitive';

describe('Gauge', () => {
  test('[GAUGE-BUS-U01] draws the short bar against the largest and writes the value in a fixed, right-aligned column', () => {
    const { container } = render(
      <Gauge max={4} value={1}>
        1 min
      </Gauge>,
    );
    const value = within(container).getByText('1 min', { selector: 'span' });
    expect(value.className).toBe('w-20 text-right text-xs text-muted tabular-nums');
    expect(container.querySelectorAll('rect')[1]?.getAttribute('width')).toBe('250');
  });
});
