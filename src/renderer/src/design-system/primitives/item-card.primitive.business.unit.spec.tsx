import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ItemCard } from './item-card.primitive';

describe('ItemCard', () => {
  test('[ITMCRD-BUS-U01] the drawing, the name with its line below and, apart, the actions', () => {
    const { container } = render(
      <ItemCard
        detail="evals/tsc.sh"
        leading={<i>T</i>}
        title="tipos"
        trailing={<button type="button">Tirar</button>}
      />,
    );
    const view = within(container);
    expect(view.getByText('tipos').nextElementSibling?.textContent).toBe('evals/tsc.sh');
    expect(view.getAllByRole('button').map((button) => button.textContent)).toStrictEqual([
      'Tirar',
    ]);
  });

  test('[ITMCRD-BUS-U02] with a toggle, the drawing and the name open what is below, and the card lights up', () => {
    const asked: string[] = [];
    const { container, rerender } = render(
      <ItemCard
        label="tipos"
        leading={<i>T</i>}
        onToggle={() => asked.push('toggle')}
        title="tipos"
      />,
    );
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'tipos' }));
    expect(asked).toStrictEqual(['toggle']);
    rerender(
      <ItemCard label="tipos" leading={<i>T</i>} onToggle={() => {}} open title="tipos">
        <p>script</p>
      </ItemCard>,
    );
    expect(view.getByRole('button', { name: 'tipos' }).getAttribute('aria-expanded')).toBe('true');
    expect(view.getByText('script').parentElement?.className).toBe(
      'flex flex-col gap-2 border-t border-line p-3',
    );
    expect(container.firstElementChild?.className.endsWith('border-line-strong bg-surface')).toBe(
      true,
    );
  });

  test('[ITMCRD-BUS-U03] with only empty children (nothing to show below), no line and no space below', () => {
    const { container } = render(
      <ItemCard leading={<i>T</i>} title="tipos">
        {false}
        {undefined}
      </ItemCard>,
    );
    expect(container.firstElementChild?.childElementCount).toBe(1);
  });
});
