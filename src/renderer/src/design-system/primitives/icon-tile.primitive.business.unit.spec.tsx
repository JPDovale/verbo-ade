import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { IconTile } from './icon-tile.primitive';

describe('IconTile', () => {
  test('[ICTILE-BUS-U01] an icon in a small square, the size of a server logo', () => {
    const { container } = render(<IconTile name="terminal" />);
    expect(container.firstElementChild?.className).toBe(
      'flex size-9 shrink-0 items-center justify-center rounded-lg bg-line',
    );
    expect(container.querySelectorAll('svg')).toHaveLength(1);
  });

  test('[ICTILE-BUS-U02] in the accent colour, for what is running', () => {
    const { container } = render(<IconTile accent name="test" />);
    expect(container.querySelector('svg')?.getAttribute('class')?.endsWith(' text-accent')).toBe(
      true,
    );
  });
});
