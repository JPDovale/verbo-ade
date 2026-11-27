import { fireEvent, render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Header } from './header.primitive';

describe('Header', () => {
  test('[HEADER-BUS-U01] is the header of a window: a compact row over a faint line, not draggable by default', () => {
    const { container } = render(
      <Header>
        <span>Vega</span>
      </Header>,
    );
    expect(container.innerHTML).toBe(
      '<header class="flex h-10 shrink-0 items-center gap-2.5 border-b border-line px-3" draggable="false"><span>Vega</span></header>',
    );
  });

  test('[HEADER-BUS-U02] with onDragStart, is the handle that moves the window', () => {
    const moves: string[] = [];
    const { container } = render(
      <Header onDragEnd={() => moves.push('end')} onDragStart={() => moves.push('start')}>
        <span>Vega</span>
      </Header>,
    );
    const header = container.querySelector('header');
    expect(header?.getAttribute('draggable')).toBe('true');
    expect(header?.className).toBe(
      'flex h-10 shrink-0 items-center gap-2.5 border-b border-line px-3 cursor-grab active:cursor-grabbing',
    );
    fireEvent.dragStart(header ?? container, { dataTransfer: { effectAllowed: '' } });
    fireEvent.dragEnd(header ?? container);
    expect(moves).toStrictEqual(['start', 'end']);
  });
});
