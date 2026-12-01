import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Ends } from './ends.primitive';

describe('Ends', () => {
  test('[ENDS-BUS-U01] writes the two ends of the axis, and nothing without them', () => {
    expect(render(<Ends end="01/12" start="29/11" />).container.textContent).toBe('29/1101/12');
    expect(render(<Ends />).container.childElementCount).toBe(0);
  });
});
