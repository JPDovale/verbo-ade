import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Sketch } from './sketch.primitive';

describe('Sketch', () => {
  test('[SKETCH-BUS-U01] is a faded block that pulses slowly, out of the accessibility tree, with no text', () => {
    const { container } = render(<Sketch />);
    const block = container.firstElementChild;
    expect(container.children).toHaveLength(1);
    expect(block?.tagName).toBe('SPAN');
    expect(block?.getAttribute('aria-hidden')).toBe('true');
    expect(block?.className).toBe(
      'h-2.5 w-16 shrink-0 rounded-full bg-line motion-safe:animate-pulse',
    );
    expect(container.textContent).toBe('');
  });
});
