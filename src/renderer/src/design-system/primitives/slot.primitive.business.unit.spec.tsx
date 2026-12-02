import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Slot } from './slot.primitive';

describe('Slot', () => {
  test('[SLOT0-BUS-U01] keeps the place of an icon button, hidden from assistive technology', () => {
    expect(render(<Slot />).container.innerHTML).toBe(
      '<span aria-hidden="true" class="size-6 shrink-0"></span>',
    );
  });

  test('[SLOT0-BUS-U02] keeps the place of a checkbox, when asked for one', () => {
    expect(render(<Slot of="box" />).container.innerHTML).toBe(
      '<span aria-hidden="true" class="size-3.5 shrink-0"></span>',
    );
  });
});
