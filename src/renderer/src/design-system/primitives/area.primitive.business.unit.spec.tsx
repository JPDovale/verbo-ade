import { fireEvent, render } from '@testing-library/react';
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

  test('[AREA-BUS-U03] hidden, it stays mounted but out of sight; measured, it tells its width and height as they change', () => {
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
    const sizes: number[][] = [];
    const hidden = render(<Area hidden>a</Area>).container;
    const measured = render(
      <Area onSize={(width, height) => sizes.push([width, height])}>b</Area>,
    ).container;
    const area = measured.firstElementChild ?? measured;
    area.getBoundingClientRect = () => DOMRect.fromRect({ width: 1280.4, height: 700.6 });
    observed[0]?.([], new Watcher(() => {}));
    area.getBoundingClientRect = () => DOMRect.fromRect({ width: 0, height: 0 });
    observed[0]?.([], new Watcher(() => {}));
    globalThis.ResizeObserver = original;
    expect(hidden.firstElementChild?.hasAttribute('hidden')).toBe(true);
    expect(sizes).toStrictEqual([[1280, 701]]);
  });

  test('[AREA-BUS-U04] the frame of a window enters once, when born: showing it again does not repeat it, and what is inside does not enter', () => {
    const { container, rerender } = render(
      <Area frame>
        <span>aba</span>
      </Area>,
    );
    const frame = container.firstElementChild ?? container;
    expect(frame.className).toBe(
      'flex min-h-0 min-w-0 basis-0 grow-12 flex-col motion-safe:animate-enter',
    );
    expect(frame.getAttribute('data-frame')).toBe('true');
    fireEvent.animationEnd(frame.firstElementChild ?? frame);
    expect(frame.className).toBe(
      'flex min-h-0 min-w-0 basis-0 grow-12 flex-col motion-safe:animate-enter',
    );
    fireEvent.animationEnd(frame);
    rerender(
      <Area frame hidden>
        <span>aba</span>
      </Area>,
    );
    rerender(
      <Area frame>
        <span>aba</span>
      </Area>,
    );
    expect(frame.className).toBe('flex min-h-0 min-w-0 basis-0 grow-12 flex-col');
  });

  test('[AREA-BUS-U05] a still frame is born without entering, and staying still is only decided at birth', () => {
    const { container, rerender } = render(
      <Area frame still>
        <span>aba</span>
      </Area>,
    );
    const frame = container.firstElementChild ?? container;
    expect(frame.className).toBe('flex min-h-0 min-w-0 basis-0 grow-12 flex-col');
    expect(frame.getAttribute('data-frame')).toBe('true');
    rerender(
      <Area frame>
        <span>aba</span>
      </Area>,
    );
    expect(frame.className).toBe('flex min-h-0 min-w-0 basis-0 grow-12 flex-col');
    const moving = render(
      <Area frame still={false}>
        <span>aba</span>
      </Area>,
    );
    expect(moving.container.firstElementChild?.className).toBe(
      'flex min-h-0 min-w-0 basis-0 grow-12 flex-col motion-safe:animate-enter',
    );
  });
});
