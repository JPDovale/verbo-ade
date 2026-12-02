import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ItemLine } from './item-line.primitive';

describe('ItemLine', () => {
  test('[ITEMLN-BUS-U01] one line: the control on the left, the name, each value pressable by itself, the control on the right', () => {
    const pressed: string[] = [];
    const { container } = render(
      <ItemLine
        after={<button type="button">Parar</button>}
        before={<input aria-label="Marcar" type="checkbox" />}
        links={[
          { value: '4317', label: 'Abrir 4317', onPress: () => pressed.push('4317') },
          { value: '4318', label: 'Abrir 4318', onPress: () => pressed.push('4318') },
        ]}
        name="otel-collector"
      />,
    );
    const view = within(container);
    expect(container.textContent).toBe('otel-collector43174318Parar');
    expect(view.getByRole('checkbox', { name: 'Marcar' })).toBeInstanceOf(HTMLInputElement);
    fireEvent.click(view.getByRole('button', { name: 'Abrir 4318' }));
    expect(pressed).toStrictEqual(['4318']);
  });

  test('[ITEMLN-BUS-U02] without values, only the name', () => {
    const { container } = render(<ItemLine name="worker" />);
    expect(container.textContent).toBe('worker');
    expect(within(container).queryAllByRole('button')).toStrictEqual([]);
  });
});
