import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Logo } from './logo.primitive';

const TILE = 'flex size-9 shrink-0 items-center justify-center rounded-lg bg-line';

describe('Logo', () => {
  test('[LOGO-BUS-U01] a known service shows its mark, in the colour of the text, in a little square', () => {
    const { container } = render(<Logo name="github" />);
    expect(container.firstElementChild?.className).toBe(TILE);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('class')).toBe('size-5 fill-current text-text');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.querySelector('path')?.getAttribute('d')?.slice(0, 10)).toBe('M12 .297c-');
  });

  test('[LOGO-BUS-U02] a server without a free mark shows an icon of what it does', () => {
    const { container } = render(<Logo name="playwright" />);
    expect(container.querySelector('svg')?.getAttribute('class')).toBe(
      'lucide lucide-drama size-5 text-text',
    );
  });

  test('[LOGO-BUS-U03] any other server shows the initial of its name', () => {
    const { container } = render(<Logo name="linear" />);
    expect(container.textContent).toBe('L');
    expect(container.querySelector('svg')).toBe(null);
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
  });
});
