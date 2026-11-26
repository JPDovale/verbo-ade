import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Spacer } from './spacer.primitive';

describe('Spacer', () => {
  test('[SPACER-BUS-U01] takes the space left over, hidden from assistive technology', () => {
    const { container } = render(<Spacer />);
    expect(container.innerHTML).toBe('<div aria-hidden="true" class="flex-1"></div>');
  });
});
