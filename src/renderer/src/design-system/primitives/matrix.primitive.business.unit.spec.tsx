import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Matrix, type MatrixProps, type MatrixRow } from './matrix.primitive';

const columns = [
  { short: 'un', name: 'unit' },
  { short: 'e2', name: 'e2e' },
];

const fields: MatrixProps['fields'] = [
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
  test('[MATRIX-BUS-U01] a list of pressable lines, each with its fields and a cell per column named by its state', () => {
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
        cell.className,
      ]),
    ).toStrictEqual([
      ['unit: passou', 'box-border size-5 shrink-0 rounded-md bg-positive'],
      ['e2e: falhou', 'box-border size-5 shrink-0 rounded-md bg-danger'],
    ]);
    fireEvent.click(view.getByRole('button', { name: 'Execução b' }));
    expect(pressed).toStrictEqual(['b']);
    unmount();
  });

  test('[MATRIX-BUS-U02] the header names the fields and the columns (the whole name in the tip) and stays out of what is read aloud', () => {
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

  test('[MATRIX-BUS-U03] wide, a table in the columns of the fields; narrow, the header hides and the lines wrap instead of scrolling sideways', () => {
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
    const line = view.getByRole('button', { name: 'Execução a' });
    const header = container.querySelector('[aria-hidden]');
    // Cada campo tem a mesma largura no cabeçalho e na linha: as colunas se alinham.
    expect(Array.from(line.children, (field) => field.className)).toStrictEqual([
      'flex max-w-full min-w-0 items-center gap-2 @3xl:w-28 @3xl:shrink-0',
      'flex max-w-full min-w-0 items-center gap-2 @3xl:flex-1',
      'flex max-w-full flex-wrap gap-2',
    ]);
    expect(Array.from(header?.children ?? [], (field) => field.className)).toStrictEqual([
      'min-w-0 truncate @3xl:w-28 @3xl:shrink-0',
      'min-w-0 truncate @3xl:flex-1',
      'flex max-w-full flex-wrap gap-2',
    ]);
    expect(container.firstElementChild?.firstElementChild?.textContent).toBe('do cacheesperando');
    // Estreita, a linha quebra e o cabeçalho some; larga, a linha não quebra e o cabeçalho aparece.
    expect(line.className).toBe(
      'flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3 text-left transition hover:bg-surface @3xl:flex-nowrap',
    );
    expect(header?.className).toBe(
      'hidden items-end gap-4 border-b border-line px-3 pb-2 text-xs text-muted @3xl:flex @3xl:flex-nowrap',
    );
    unmount();
  });
});
