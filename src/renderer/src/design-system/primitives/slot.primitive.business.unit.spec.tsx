import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Slot } from './slot.primitive';

describe('Slot', () => {
  test('[SLOT0-BUS-U01] keeps the place of an icon button, hidden from assistive technology', () => {
    expect(render(<Slot />).container.innerHTML).toBe(
      '<span aria-hidden="true" class="size-6 shrink-0"></span>',
    );
  });
});
