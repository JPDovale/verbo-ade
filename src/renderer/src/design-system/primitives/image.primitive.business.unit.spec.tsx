import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Image } from './image.primitive';

describe('Image', () => {
  test('[IMAGE-BUS-U01] shows an icon in the icon size, described and not draggable', () => {
    const { container } = render(<Image description="Pasta" size="icon" source="/pasta.svg" />);
    expect(container.innerHTML).toBe(
      '<img alt="Pasta" class="size-6" draggable="false" src="/pasta.svg">',
    );
  });

  test('[IMAGE-BUS-U02] shows a small image in the small size', () => {
    const { container } = render(<Image description="Claude" size="small" source="/claude.svg" />);
    expect(container.innerHTML).toBe(
      '<img alt="Claude" class="size-4" draggable="false" src="/claude.svg">',
    );
  });

  test('[IMAGE-BUS-U03] shows a chat image whole, up to the width of the column', () => {
    const { container } = render(
      <Image description="print.png" size="preview" source="data:image/png;base64,AA==" />,
    );
    expect(container.innerHTML).toBe(
      '<img alt="print.png" class="max-h-80 max-w-full rounded-lg object-contain" draggable="false" src="data:image/png;base64,AA==">',
    );
  });
});
