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

  test('[ITEMLN-BUS-U03] the values go on a line of their own under the name, and the name cut short shows itself entire on hover', () => {
    const name = 'otel-collector-do-projeto-da-loja-com-nome-comprido';
    const pressed: string[] = [];
    const { container } = render(
      <ItemLine
        links={[
          { value: '4317', label: 'Abrir 4317', onPress: () => pressed.push('4317') },
          { value: '4318', label: 'Abrir 4318', onPress: () => pressed.push('4318') },
          { value: '13133', label: 'Abrir 13133', onPress: () => pressed.push('13133') },
        ]}
        name={name}
      />,
    );
    const view = within(container);
    const ports = view.getByRole('button', { name: 'Abrir 4317' }).parentElement;
    expect(ports?.className).toBe('flex flex-wrap items-center');
    expect(view.getAllByRole('button').map((button) => button.parentElement)).toStrictEqual([
      ports,
      ports,
      ports,
    ]);
    expect(ports?.textContent).toBe('4317431813133');
    const label = view.getByText(name);
    expect(label.tagName).toBe('SPAN');
    expect(label.getAttribute('title')).toBe(name);
    expect(label.parentElement?.nextElementSibling).toBe(ports);
    expect(ports?.parentElement?.className).toBe('flex min-w-0 flex-1 flex-col');
    fireEvent.click(view.getByRole('button', { name: 'Abrir 13133' }));
    expect(pressed).toStrictEqual(['13133']);
  });
});
