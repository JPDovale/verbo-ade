import { createEvent, fireEvent, render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Tile, type Edge } from './tile.primitive';

const FRAME =
  'relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-canvas motion-safe:not-in-data-frame:animate-enter';

describe('Tile', () => {
  test('[TILE-BUS-U01] is a floating window: rounded, with a faint border, entering with the app transition', () => {
    const { container } = render(
      <Tile>
        <span>janela</span>
      </Tile>,
    );
    expect(container.firstElementChild?.className).toBe(FRAME);
    expect(container.firstElementChild?.innerHTML).toBe('<span>janela</span>');
  });

  test('[TILE-BUS-U02] lights the half of the side where the dragged window would land', () => {
    const { container } = render(
      <Tile drop="top">
        <span>janela</span>
      </Tile>,
    );
    expect(container.querySelector('[aria-hidden]')?.className).toBe(
      'pointer-events-none absolute z-10 rounded-xl bg-accent opacity-20 transition-all inset-x-0 top-0 h-1/2',
    );
  });

  test('[TILE-BUS-U03] tells the side under the pointer while dragging over, when leaving, and on drop', () => {
    const seen: (Edge | 'leave')[] = [];
    const { container } = render(
      <Tile
        onDragLeave={() => seen.push('leave')}
        onDragOver={(edge) => seen.push(edge)}
        onDrop={(edge) => seen.push(edge)}
      >
        <span>janela</span>
      </Tile>,
    );
    const tile = container.firstElementChild ?? container;
    fireEvent.dragOver(tile);
    fireEvent.dragLeave(tile);
    fireEvent.drop(tile);
    expect(seen).toStrictEqual(['right', 'leave', 'right']);
  });

  test('[TILE-BUS-U04] in the core of the window the drop is the centre (it joins its tabs), and a touch tells the window is in use', () => {
    const seen: string[] = [];
    const { container } = render(
      <Tile drop="center" onDragOver={(edge) => seen.push(edge)} onFocus={() => seen.push('touch')}>
        <span>janela</span>
      </Tile>,
    );
    const tile = container.firstElementChild ?? container;
    tile.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: 0, width: 100, height: 100 });
    const over = (clientX: number, clientY: number): void => {
      const event = createEvent.dragOver(tile);
      Object.defineProperties(event, { clientX: { value: clientX }, clientY: { value: clientY } });
      fireEvent(tile, event);
    };
    over(50, 50);
    over(5, 50);
    fireEvent.pointerDown(tile);
    expect(seen).toStrictEqual(['center', 'left', 'touch']);
    expect(container.querySelector('[aria-hidden]')?.className).toBe(
      'pointer-events-none absolute z-10 rounded-xl bg-accent opacity-20 transition-all inset-1/4',
    );
  });
});
