import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { InputBox } from './input-box.primitive';

describe('InputBox', () => {
  test('[INPBOX-BUS-U01] is a rounded box holding everything, whose border lights up when something inside has the focus', () => {
    const { container } = render(
      <InputBox>
        <span>campo</span>
      </InputBox>,
    );
    expect(container.innerHTML).toBe(
      '<div class="flex w-full min-w-0 flex-col gap-1.5 rounded-xl border border-line bg-chrome p-2 transition-colors focus-within:border-accent"><span>campo</span></div>',
    );
  });
});
