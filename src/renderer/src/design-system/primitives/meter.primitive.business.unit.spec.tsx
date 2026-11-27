import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Meter } from './meter.primitive';

describe('Meter', () => {
  test('[METERP-BUS-U01] fills as much as was used, in the colour of the state, full width by default', () => {
    const { container } = render(<Meter tone="warning" used={87.4} />);
    const meter = container.querySelector('svg');
    expect(meter?.getAttribute('class')).toBe('shrink-0 rounded-full h-1.5 w-full');
    expect(meter?.children[1]?.getAttribute('width')).toBe('87');
    expect(meter?.children[1]?.getAttribute('class')).toBe('fill-accent');
  });

  test('[METERP-BUS-U02] the mini size is short and thin; the value stays between 0 and 100', () => {
    const { container } = render(<Meter size="mini" tone="limited" used={140} />);
    const meter = container.querySelector('svg');
    expect(meter?.getAttribute('class')).toBe('shrink-0 rounded-full h-1 w-5');
    expect(meter?.children[1]?.getAttribute('width')).toBe('100');
    expect(meter?.children[1]?.getAttribute('class')).toBe('fill-danger');
  });
});
