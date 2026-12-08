import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Workbench } from './workbench.primitive';

describe('Workbench', () => {
  test('[WORKBE-BUS-U01] the main part and, beside it, the named column, each scrolling on its own with the room of the bar kept when the window is wide', () => {
    render(<Workbench main={<p>prompt</p>} side={<p>modelo</p>} sideLabel="Como roda" />);
    const side = screen.getByRole('complementary', { name: 'Como roda' });
    expect(side.textContent).toBe('modelo');
    expect(side.className).toBe(
      'flex shrink-0 flex-col gap-6 border-t border-line p-5 @5xl:scrollbar-stable @5xl:w-md @5xl:overflow-y-auto @5xl:border-t-0 @5xl:border-l @6xl:w-lg',
    );
    const main = screen.getByText('prompt').parentElement;
    expect(main?.className).toBe(
      'flex shrink-0 flex-col gap-6 px-7 pt-6 pb-6 @5xl:scrollbar-stable @5xl:min-w-0 @5xl:flex-1 @5xl:overflow-y-auto',
    );
    expect(main?.nextElementSibling).toBe(side);
  });
});
