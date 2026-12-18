import { fireEvent, render, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { Fit } from './fit.primitive';

/** O `ResizeObserver` do navegador, de volta ao fim de cada caso. */
const ORIGINAL = globalThis.ResizeObserver;

afterEach(() => {
  globalThis.ResizeObserver = ORIGINAL;
});

/** O observador que vai junto de cada aviso: não anota nada. */
class Idle implements ResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

/**
 * Um `ResizeObserver` de mentira: anota o que observa e guarda quem avisar, para a spec chamar (o
 * último observador criado).
 */
function watching() {
  const callbacks: ResizeObserverCallback[] = [];
  const observed: Element[] = [];
  const disconnected: number[] = [];
  class Watcher implements ResizeObserver {
    constructor(callback: ResizeObserverCallback) {
      callbacks.push(callback);
    }
    observe(target: Element): void {
      observed.push(target);
    }
    unobserve(): void {}
    disconnect(): void {
      disconnected.push(disconnected.length);
    }
  }
  globalThis.ResizeObserver = Watcher;
  const fire = (): void => callbacks[callbacks.length - 1]?.([], new Idle());
  return { observed, disconnected, fire };
}

/** Dá ao elemento a largura dada, em pixels. */
function sized(element: Element | null | undefined, width: number): void {
  Object.defineProperty(element ?? {}, 'getBoundingClientRect', {
    configurable: true,
    value: () => DOMRect.fromRect({ width, height: 24 }),
  });
}

describe('Fit', () => {
  test('[FIT-BUS-U01] an area to the right that holds what is inside without squeezing it', () => {
    const { container } = render(<Fit onFit={() => {}}>quadros</Fit>);
    expect(container.innerHTML).toBe(
      '<div class="flex min-w-0 justify-end"><div class="flex shrink-0 items-center gap-1">quadros</div></div>',
    );
  });

  test('[FIT-BUS-U02] says the room it has, with what grows beside it, and the width of what is inside, at each change of size, until it leaves', () => {
    const watcher = watching();
    const sizes: number[][] = [];
    const { container, unmount } = render(
      <div>
        <span>fixo</span>
        <span style={{ flexGrow: 1 }}>sobra</span>
        <Fit onFit={(room, width) => sizes.push([room, width])}>quadros</Fit>
      </div>,
    );
    const bar = container.firstElementChild;
    sized(bar?.children[0], 999);
    sized(bar?.children[1], 300.4);
    sized(bar?.children[2], 200);
    sized(bar?.children[2]?.firstElementChild, 420.6);
    watcher.fire();
    sized(bar?.children[1], 0);
    sized(bar?.children[2], 150);
    watcher.fire();
    unmount();
    expect(watcher.observed.map((element) => element.textContent)).toStrictEqual([
      'quadros',
      'quadros',
      'sobra',
    ]);
    expect(sizes).toStrictEqual([
      [500, 421],
      [150, 421],
    ]);
    expect(watcher.disconnected).toStrictEqual([0]);
  });

  test('[FIT-BUS-U03] a new form of what is inside (another step) makes it measure again, even at the same size, and what is inside stays mounted, with its state', () => {
    const watcher = watching();
    const sizes: number[][] = [];
    const report = (room: number, width: number): number => sizes.push([room, width]);
    const { container, rerender } = render(
      <Fit onFit={report} shape="full">
        <input aria-label="Quadro" />
      </Fit>,
    );
    const view = within(container);
    const input = view.getByRole('textbox', { name: 'Quadro' });
    fireEvent.change(input, { target: { value: 'aberto' } });
    const area = container.firstElementChild;
    sized(area, 200);
    sized(area?.firstElementChild, 420.6);
    watcher.fire();
    rerender(
      <Fit onFit={report} shape="nameless">
        <input aria-label="Quadro" />
      </Fit>,
    );
    watcher.fire();
    rerender(
      <Fit onFit={report} shape="nameless">
        <input aria-label="Quadro" />
      </Fit>,
    );
    expect(sizes).toStrictEqual([
      [200, 421],
      [200, 421],
    ]);
    expect(watcher.observed.map((element) => element.className)).toStrictEqual([
      'flex min-w-0 justify-end',
      'flex shrink-0 items-center gap-1',
      'flex min-w-0 justify-end',
      'flex shrink-0 items-center gap-1',
    ]);
    expect(watcher.disconnected).toStrictEqual([0]);
    expect(view.getByDisplayValue('aberto')).toBe(input);
  });
});
