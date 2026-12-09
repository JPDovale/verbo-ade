import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Wallpaper } from './wallpaper.primitive';

describe('Wallpaper', () => {
  test('[WALLPA-BUS-U01] covers the window behind everything, half faded, out of the way of the pointer and of whoever cannot see it', () => {
    const { container } = render(<Wallpaper source="data:image/png;base64,iVBORw0KGgo=" />);
    const image = container.firstElementChild;
    expect(image?.getAttribute('src')).toBe('data:image/png;base64,iVBORw0KGgo=');
    expect(image?.getAttribute('aria-hidden')).toBe('true');
    expect(image?.getAttribute('alt')).toBe('');
    expect(image?.className).toBe(
      'pointer-events-none fixed inset-0 -z-10 size-full object-cover opacity-55 select-none',
    );
  });
});
