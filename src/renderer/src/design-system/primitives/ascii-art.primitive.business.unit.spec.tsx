import { fireEvent, render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { AsciiArt } from './ascii-art.primitive';

describe('AsciiArt', () => {
  test('[ASCIIA-BUS-U01] sits behind everything, out of the way of the pointer and of whoever cannot see it', () => {
    const { container } = render(<AsciiArt />);
    const art = container.firstElementChild;
    expect(art?.getAttribute('aria-hidden')).toBe('true');
    expect(art?.className.includes('-z-10')).toBe(true);
    expect(art?.className.includes('pointer-events-none')).toBe(true);
  });

  test('[ASCIIA-BUS-U02] draws one sheet of text per layer, empty while the font cell cannot be measured', () => {
    const { container } = render(<AsciiArt />);
    fireEvent(window, new Event('resize'));
    const sheets = Array.from(container.querySelectorAll('pre'), (sheet) => sheet.textContent);
    expect(sheets).toStrictEqual(['', '', '', '', '']);
  });
});
