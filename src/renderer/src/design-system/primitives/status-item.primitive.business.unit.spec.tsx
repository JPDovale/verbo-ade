import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { StatusItem } from './status-item.primitive';

describe('StatusItem', () => {
  test('[STITEM-BUS-U01] a low line: the icon, the name, how many run, lit, the other numbers and the signal, read aloud by what it says', () => {
    const asked: string[] = [];
    const { container } = render(
      <StatusItem
        accessory={<i>pulso</i>}
        count={1}
        facts={<b>2</b>}
        icon="lab"
        label="Testes"
        onPress={() => asked.push('tests')}
        spoken="Testes 2 rodando"
      />,
    );
    const item = within(container).getByRole('button', { name: 'Testes 2 rodando' });
    expect(item.className).toBe(
      'no-drag flex h-6 items-center gap-1.5 rounded-md px-1.5 text-xs text-muted transition-colors hover:bg-line hover:text-text',
    );
    expect(Array.from(item.children, (part) => part.nodeName)).toStrictEqual([
      'svg',
      'SPAN',
      'SPAN',
      'SPAN',
      'I',
    ]);
    expect(item.textContent).toBe('Testes9912pulso');
    expect(item.children[2]?.className).toBe(
      'shrink-0 rounded-sm bg-line px-1 text-center tabular-nums text-text',
    );
    expect(item.children[3]?.className).toBe('flex shrink-0 items-center gap-2 text-faint');
    fireEvent.click(item);
    expect(asked).toStrictEqual(['tests']);
  });

  test('[STITEM-BUS-U02] with nothing running, the zero stays beside the name, faded; with nothing to say aloud, the name names it', () => {
    const { container } = render(
      <StatusItem count={0} icon="sandbox" label="Sandboxes" onPress={() => {}} />,
    );
    const item = within(container).getByRole('button', { name: 'Sandboxes' });
    expect(item.textContent).toBe('Sandboxes990');
    expect(item.children).toHaveLength(3);
    expect(item.children[2]?.className).toBe(
      'shrink-0 rounded-sm bg-line px-1 text-center tabular-nums text-faint',
    );
  });

  test('[STITEM-BUS-U03] short of room, only the name gives way, cut at the end; the numbers do not shrink and nothing spills over the neighbour', () => {
    const { container } = render(
      <StatusItem
        count={2}
        facts={<b>3</b>}
        icon="queued"
        label="Fila de comandos"
        onPress={() => {}}
      />,
    );
    const item = within(container).getByRole('button', { name: 'Fila de comandos' });
    expect(item.className).toBe(
      'no-drag flex h-6 items-center gap-1.5 rounded-md px-1.5 text-xs text-muted transition-colors hover:bg-line hover:text-text',
    );
    expect(within(item).getByText('Fila de comandos').className).toBe('truncate');
    expect(within(item).getByText('Fila de comandos').parentElement?.className).toBe(
      'grid grid-cols-1',
    );
    expect(within(item).getByText('2').className).toBe(
      'shrink-0 rounded-sm bg-line px-1 text-center tabular-nums text-text',
    );
    expect(item.children[3]?.className).toBe('flex shrink-0 items-center gap-2 text-faint');
  });

  test('[STITEM-BUS-U04] from 0 to 99 the count keeps the width of two digits, held by a hidden 99 that is not read, the number centred in its pill: what comes after does not move', () => {
    const zero = render(<StatusItem count={0} icon="lab" label="Testes" onPress={() => {}} />);
    const nine = render(<StatusItem count={9} icon="lab" label="Testes" onPress={() => {}} />);
    const twelve = render(<StatusItem count={12} icon="lab" label="Testes" onPress={() => {}} />);
    expect(within(zero.container).getByText('0').innerHTML).toBe(
      '<span aria-hidden="true" class="invisible block h-0 overflow-hidden">99</span>0',
    );
    expect(within(nine.container).getByText('9').innerHTML).toBe(
      '<span aria-hidden="true" class="invisible block h-0 overflow-hidden">99</span>9',
    );
    expect(within(twelve.container).getByText('12').innerHTML).toBe(
      '<span aria-hidden="true" class="invisible block h-0 overflow-hidden">99</span>12',
    );
    expect(within(nine.container).getByText('9').className).toBe(
      'shrink-0 rounded-sm bg-line px-1 text-center tabular-nums text-text',
    );
    expect(within(twelve.container).getByText('12').className).toBe(
      'shrink-0 rounded-sm bg-line px-1 text-center tabular-nums text-text',
    );
  });
});
