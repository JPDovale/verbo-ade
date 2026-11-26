import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Image } from './image.primitive';

describe('Image', () => {
  test('[IMAGE-BUS-U01] shows the mark large, glowing on hover, described and not draggable', () => {
    const { container } = render(<Image description="Imago" size="mark" source="/imago.svg" />);
    expect(container.innerHTML).toBe(
      '<img alt="Imago" class="size-32 transition duration-300 hover:drop-shadow-glow" draggable="false" src="/imago.svg">',
    );
  });

  test('[IMAGE-BUS-U02] shows an icon in the icon size', () => {
    const { container } = render(<Image description="Pasta" size="icon" source="/pasta.svg" />);
    expect(container.innerHTML).toBe(
      '<img alt="Pasta" class="size-6" draggable="false" src="/pasta.svg">',
    );
  });

  test('[IMAGE-BUS-U03] shows a small image in the small size', () => {
    const { container } = render(<Image description="Claude" size="small" source="/claude.svg" />);
    expect(container.innerHTML).toBe(
      '<img alt="Claude" class="size-4" draggable="false" src="/claude.svg">',
    );
  });
});
