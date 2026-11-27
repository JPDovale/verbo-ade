import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Divider } from './divider.primitive';

describe('Divider', () => {
  test('[DIVIDR-BUS-U01] is a separator line with a discreet note in the middle', () => {
    const { container } = render(<Divider>Modelo: a → b</Divider>);
    const line = container.firstElementChild;
    expect(line?.className).toBe('flex items-center gap-3 text-xs text-faint');
    expect(
      within(container)
        .getAllByRole('separator')
        .map((rule) => rule.className),
    ).toStrictEqual(['min-w-6 flex-1 border-line', 'min-w-6 flex-1 border-line']);
    expect(within(container).getByText('Modelo: a → b').className).toBe(
      'max-w-md shrink text-center',
    );
  });
});
