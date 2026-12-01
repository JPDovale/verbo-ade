import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Area } from './area.primitive';

describe('Area', () => {
  test('[AREA-BUS-U01] is a column that takes its share of the space, 12 by default', () => {
    const { container } = render(
      <Area>
        <span>janela</span>
      </Area>,
    );
    expect(container.innerHTML).toBe(
      '<div class="flex min-h-0 min-w-0 basis-0 grow-12 flex-col"><span>janela</span></div>',
    );
  });

  test('[AREA-BUS-U02] takes the weight given, rounded and kept between 1 and 48, in a row or a column', () => {
    const row = render(
      <Area direction="row" weight={30.4}>
        a
      </Area>,
    ).container;
    const tiny = render(<Area weight={0.2}>b</Area>).container;
    const huge = render(<Area weight={90}>c</Area>).container;
    expect(row.firstElementChild?.className).toBe('flex min-h-0 min-w-0 basis-0 grow-30 flex-row');
    expect(tiny.firstElementChild?.className).toBe('flex min-h-0 min-w-0 basis-0 grow-1 flex-col');
    expect(huge.firstElementChild?.className).toBe('flex min-h-0 min-w-0 basis-0 grow-48 flex-col');
  });

  test('[AREA-BUS-U03] hidden, it stays mounted but out of sight; measured, it tells its width as it changes', () => {
    const observed: ResizeObserverCallback[] = [];
    class Watcher implements ResizeObserver {
      constructor(callback: ResizeObserverCallback) {
        observed.push(callback);
      }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    }
    const original = globalThis.ResizeObserver;
    globalThis.ResizeObserver = Watcher;
    const widths: number[] = [];
    const hidden = render(<Area hidden>a</Area>).container;
    const measured = render(<Area onWidth={(width) => widths.push(width)}>b</Area>).container;
    const area = measured.firstElementChild ?? measured;
    area.getBoundingClientRect = () => DOMRect.fromRect({ width: 1280.4, height: 700 });
    observed[0]?.([], new Watcher(() => {}));
    area.getBoundingClientRect = () => DOMRect.fromRect({ width: 0, height: 0 });
    observed[0]?.([], new Watcher(() => {}));
    globalThis.ResizeObserver = original;
    expect(hidden.firstElementChild?.hasAttribute('hidden')).toBe(true);
    expect(widths).toStrictEqual([1280]);
  });
});
