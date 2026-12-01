import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Columns } from './columns.primitive';

/** Cada parte desenhada numa coluna: a cor, onde começa e a altura. */
const rects = (column: Element | undefined) =>
  [...(column?.querySelectorAll('rect') ?? [])].map((rect) => [
    rect.getAttribute('class'),
    rect.getAttribute('y'),
    rect.getAttribute('height'),
  ]);

describe('Columns', () => {
  test('[COLUMN-BUS-U01] draws each column on the same scale, parts stacked from the bottom', () => {
    const { container } = render(
      <Columns
        columns={[
          {
            key: 'a',
            label: '29/11: 4 execuções',
            parts: [
              { value: 3, tone: 'positive' },
              { value: 1, tone: 'danger' },
            ],
            tip: 'quatro',
          },
          {
            key: 'b',
            label: '30/11: 2 execuções',
            parts: [{ value: 2, tone: 'info' }],
            tip: 'duas',
          },
        ]}
        end="30/11"
        label="Execuções por dia"
        start="29/11"
        top="4"
      />,
    );
    const view = within(container);
    expect(view.getByRole('figure', { name: 'Execuções por dia' }).textContent).toBe('429/1130/11');
    const [first, second] = view.getAllByRole('button');
    expect(rects(first)).toStrictEqual([
      ['fill-positive', '25', '75'],
      ['fill-danger', '0', '22.5'],
    ]);
    expect(rects(second)).toStrictEqual([['fill-syntax-property', '50', '50']]);
  });

  test('[COLUMN-BUS-U02] each column is named with its numbers and shows its detail when focused', () => {
    const view = within(
      render(
        <Columns
          columns={[{ key: 'a', label: '29/11: 1 execução', parts: [], tip: 'uma execução' }]}
          label="Duração"
        />,
      ).container,
    );
    const column = view.getByRole('button', { name: '29/11: 1 execução' });
    fireEvent.focus(column);
    expect(view.getByRole('tooltip').textContent).toBe('uma execução');
    expect(column.querySelectorAll('rect').length).toBe(0);
  });
});
