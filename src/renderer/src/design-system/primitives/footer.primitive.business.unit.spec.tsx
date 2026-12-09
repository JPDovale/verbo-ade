import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Footer } from './footer.primitive';

describe('Footer', () => {
  test('[FOOTER-BUS-U01] sits below the scrolling area, with no line above and no colour of its own', () => {
    const { container } = render(
      <Footer>
        <span>caixa</span>
      </Footer>,
    );
    expect(container.innerHTML).toBe(
      '<footer class="flex flex-col gap-2 pt-1 pb-4"><span>caixa</span></footer>',
    );
  });
});
