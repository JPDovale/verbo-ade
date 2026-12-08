import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Matrix, type MatrixRow } from './matrix.primitive';

const columns = [
  { short: 'un', name: 'unit' },
  { short: 'e2', name: 'e2e' },
];

/** Uma linha com as casas dadas, anotando quando é pressionada. */
function rowOf(id: string, selected: boolean, pressed: string[]): MatrixRow {
  return {
    id,
    label: `Execução ${id}`,
    lead: <span>{id}</span>,
    selected,
    onPress: () => pressed.push(id),
    cells: [
      { tone: 'positive', label: 'unit: passou' },
      { tone: 'danger', label: 'e2e: falhou' },
    ],
  };
}

describe('Matrix', () => {
  test('[MTRX-BUS-U01] a list of pressable lines, each with a cell per column named by its state; the chosen one is pressed', () => {
    const pressed: string[] = [];
    const { container, unmount } = render(
      <Matrix
        columns={columns}
        heading="Quem pediu"
        label="Execuções"
        rows={[rowOf('a', true, pressed), rowOf('b', false, pressed)]}
      />,
    );
    const view = within(container);
    const list = view.getByRole('list', { name: 'Execuções' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    const first = view.getByRole('button', { name: 'Execução a' });
    expect(first.getAttribute('aria-pressed')).toBe('true');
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

  test('[MTRX-BUS-U02] the header names the columns (the whole name in the tip) and stays out of what is read aloud', () => {
    const { container, unmount } = render(
      <Matrix columns={columns} heading="Quem pediu" label="Execuções" rows={[]} />,
    );
    const header = container.querySelector('[aria-hidden]');
    expect(header?.textContent).toBe('Quem pediuune2');
    expect(
      [...(header?.querySelectorAll('[title]') ?? [])].map((name) => name.getAttribute('title')),
    ).toStrictEqual(['unit', 'e2e']);
    unmount();
  });

  test('[MTRX-BUS-U03] lines and header wrap instead of scrolling sideways, and the legend says what each color means', () => {
    const { container, unmount } = render(
      <Matrix
        columns={columns}
        heading="Quem pediu"
        label="Execuções"
        legend={[
          { tone: 'reused', label: 'do cache' },
          { tone: 'pending', label: 'esperando' },
        ]}
        rows={[rowOf('a', false, [])]}
      />,
    );
    const view = within(container);
    expect(container.firstElementChild?.firstElementChild?.textContent).toBe('do cacheesperando');
    expect(view.getByRole('button', { name: 'Execução a' }).className).toContain('flex-wrap');
    expect(container.querySelector('[aria-hidden]')?.className).toContain('flex-wrap');
    unmount();
  });
});
