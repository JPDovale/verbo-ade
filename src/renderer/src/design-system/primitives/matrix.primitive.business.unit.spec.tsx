import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Matrix, type MatrixField, type MatrixRow } from './matrix.primitive';

const columns = [
  { short: 'un', name: 'unit' },
  { short: 'e2', name: 'e2e' },
];

const fields: MatrixField[] = [
  { label: 'Estado', size: 'small' },
  { label: 'Quem pediu', size: 'fill' },
];

/** Uma linha com as casas dadas, anotando quando é pressionada. */
function rowOf(id: string, pressed: string[]): MatrixRow {
  return {
    id,
    label: `Execução ${id}`,
    fields: [<span key="state">passou</span>, <span key="who">{id}</span>],
    onPress: () => pressed.push(id),
    cells: [
      { tone: 'positive', label: 'unit: passou' },
      { tone: 'danger', label: 'e2e: falhou' },
    ],
  };
}

describe('Matrix', () => {
  test('[MTRX-BUS-U01] a list of pressable lines, each with its fields and a cell per column named by its state', () => {
    const pressed: string[] = [];
    const { container, unmount } = render(
      <Matrix
        columns={columns}
        fields={fields}
        label="Execuções"
        rows={[rowOf('a', pressed), rowOf('b', pressed)]}
      />,
    );
    const view = within(container);
    const list = view.getByRole('list', { name: 'Execuções' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    const first = view.getByRole('button', { name: 'Execução a' });
    expect(first.textContent).toBe('passoua');
    expect(
      [...first.querySelectorAll('[title]')].map((cell) => [
        cell.getAttribute('title'),
        cell.className.includes('bg-positive') || cell.className.includes('bg-danger'),
      ]),
    ).toStrictEqual([
      ['unit: passou', true],
      ['e2e: falhou', true],
    ]);
    fireEvent.click(view.getByRole('button', { name: 'Execução b' }));
    expect(pressed).toStrictEqual(['b']);
    unmount();
  });

  test('[MTRX-BUS-U02] the header names the fields and the columns (the whole name in the tip) and stays out of what is read aloud', () => {
    const { container, unmount } = render(
      <Matrix columns={columns} fields={fields} label="Execuções" rows={[]} />,
    );
    const header = container.querySelector('[aria-hidden]');
    expect(header?.textContent).toBe('EstadoQuem pediuune2');
    expect(
      [...(header?.querySelectorAll('[title]') ?? [])].map((name) => name.getAttribute('title')),
    ).toStrictEqual(['unit', 'e2e']);
    unmount();
  });

  test('[MTRX-BUS-U03] wide, a table in the columns of the fields; narrow, the header hides and the lines wrap instead of scrolling sideways', () => {
    const { container, unmount } = render(
      <Matrix
        columns={columns}
        fields={fields}
        label="Execuções"
        legend={[
          { tone: 'reused', label: 'do cache' },
          { tone: 'pending', label: 'esperando' },
        ]}
        rows={[rowOf('a', [])]}
      />,
    );
    const view = within(container);
    const root = container.firstElementChild as HTMLElement;
    expect(root.style.getPropertyValue('--matrix-columns')).toBe('7rem minmax(0,1fr) auto');
    expect(root.firstElementChild?.textContent).toBe('do cacheesperando');
    const line = view.getByRole('button', { name: 'Execução a' }).className;
    expect(line).toContain('flex-wrap');
    expect(line).toContain('@3xl:grid-cols-(--matrix-columns)');
    expect(container.querySelector('[aria-hidden]')?.className).toContain('hidden');
    unmount();
  });
});
