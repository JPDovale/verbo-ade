import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Monogram } from './monogram.primitive';

describe('Monogram', () => {
  test('[MONOGR-BUS-U01] the first letter of the name, upper case, in a little square hidden from screen readers', () => {
    const { container } = render(<Monogram name="context7" />);
    const square = container.firstElementChild;
    expect(square?.textContent).toBe('C');
    expect(square?.getAttribute('aria-hidden')).toBe('true');
    expect(square?.className).toBe(
      'flex size-9 shrink-0 items-center justify-center rounded-lg bg-line text-sm font-semibold text-muted',
    );
  });
});
