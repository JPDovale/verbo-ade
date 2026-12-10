import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Spacer } from './spacer.primitive';

describe('Spacer', () => {
  test('[SPACER-BUS-U01] takes the space left over, hidden from assistive technology', () => {
    const { container } = render(<Spacer />);
    expect(container.innerHTML).toBe('<div aria-hidden="true" class="flex-1"></div>');
  });

  test('[SPACER-BUS-U02] the grip keeps a minimum width, to still drag the window by the title bar', () => {
    const { container } = render(<Spacer variant="grip" />);
    expect(container.innerHTML).toBe('<div aria-hidden="true" class="min-w-16 flex-1"></div>');
  });
});
