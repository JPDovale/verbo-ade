import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Footer } from './footer.primitive';

describe('Footer', () => {
  test('[FOOTER-BUS-U01] sticks to the bottom of the scrolling area, with no line above and the window background behind it', () => {
    const { container } = render(
      <Footer>
        <span>caixa</span>
      </Footer>,
    );
    expect(container.innerHTML).toBe(
      '<footer class="sticky bottom-0 mt-auto flex flex-col gap-2 glass-veil pt-1 pb-4"><span>caixa</span></footer>',
    );
  });
});
