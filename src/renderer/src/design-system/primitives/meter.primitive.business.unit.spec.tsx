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

  test('[METERP-BUS-U03] upright, it is thin and short and fills from the bottom up, as much as was used, in the colour of the state', () => {
    const { container } = render(<Meter size="upright" tone="warning" used={76.6} />);
    const meter = container.querySelector('svg');
    expect(meter?.getAttribute('class')).toBe('shrink-0 rounded-full h-3.5 w-1');
    expect(meter?.getAttribute('viewBox')).toBe('0 0 4 100');
    expect(meter?.children[1]?.getAttribute('height')).toBe('77');
    expect(meter?.children[1]?.getAttribute('y')).toBe('23');
    expect(meter?.children[1]?.getAttribute('class')).toBe('fill-accent');
  });

  test('[METERP-BUS-U04] upright, an empty one shows only the track and a full one is filled to the top, red when limited', () => {
    const empty = render(<Meter size="upright" tone="ok" used={-5} />).container.querySelector(
      'svg',
    );
    const full = render(<Meter size="upright" tone="limited" used={130} />).container.querySelector(
      'svg',
    );
    expect(empty?.children[1]?.getAttribute('height')).toBe('0');
    expect(full?.children[1]?.getAttribute('y')).toBe('0');
    expect(full?.children[1]?.getAttribute('class')).toBe('fill-danger');
  });
});
