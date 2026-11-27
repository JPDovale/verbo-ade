import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Footer } from './footer.primitive';

describe('Footer', () => {
  test('[FOOTER-BUS-U01] stays below, with a line above, in the reading column of the content', () => {
    const { container } = render(
      <Footer>
        <span>caixa</span>
      </Footer>,
    );
    expect(container.innerHTML).toBe(
      '<footer class="shrink-0 border-t border-line px-8 py-3"><div class="mx-auto flex max-w-2xl flex-col gap-2"><span>caixa</span></div></footer>',
    );
  });
});
