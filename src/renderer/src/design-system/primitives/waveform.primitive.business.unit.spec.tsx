import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { Waveform } from './waveform.primitive';

const ORIGINAL = globalThis.ResizeObserver;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  globalThis.ResizeObserver = ORIGINAL;
});

/** O que os observadores de tamanho fizeram: a resposta de cada um, chamada pela spec, e os desligados. */
const sizes: { observed: ResizeObserverCallback[]; disconnected: number } = {
  observed: [],
  disconnected: 0,
};

class Watcher implements ResizeObserver {
  constructor(callback: ResizeObserverCallback) {
    sizes.observed.push(callback);
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {
    sizes.disconnected += 1;
  }
}

/** O navegador da spec: os observadores de tamanho da spec e quem pede (ou não) menos animação. */
function browser(reduced: boolean): void {
  sizes.observed = [];
  sizes.disconnected = 0;
  globalThis.ResizeObserver = Watcher;
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => ({ matches: reduced }),
  });
}

/** A parede, com a área medida no tamanho dado e o observador dela avisando. */
function measure(container: HTMLElement, watcher: number, width: number, height: number): void {
  const area = container.firstElementChild ?? container;
  area.getBoundingClientRect = () => DOMRect.fromRect({ width, height });
  act(() => sizes.observed[watcher]?.([], new Watcher(() => {})));
}

/** A altura de cada barra, da esquerda para a direita. */
function heightsOf(container: HTMLElement): (string | null)[] {
  return Array.from(container.querySelectorAll('rect'), (bar) => bar.getAttribute('height'));
}

/** As barras como o desenho as mostra: onde, de que tamanho e de que cor. */
function barsOf(container: HTMLElement) {
  return Array.from(container.querySelectorAll('rect'), (bar) => ({
    x: bar.getAttribute('x'),
    y: bar.getAttribute('y'),
    width: bar.getAttribute('width'),
    height: bar.getAttribute('height'),
    tone: bar.getAttribute('class'),
  }));
}

describe('Waveform', () => {
  test('[WAVEFO-BUS-U01] starts with every bar at the least height and fills the width with more bars, never wider ones', () => {
    browser(false);
    const { container } = render(<Waveform sample={() => 0} />);
    measure(container, 0, 31, 20);
    const narrow = barsOf(container);
    measure(container, 0, 58, 20);
    expect(narrow).toStrictEqual([
      { x: '4', y: '8.5', width: '3', height: '3', tone: 'fill-line-strong' },
      { x: '9', y: '8.5', width: '3', height: '3', tone: 'fill-line-strong' },
      { x: '14', y: '8.5', width: '3', height: '3', tone: 'fill-line-strong' },
      { x: '19', y: '8.5', width: '3', height: '3', tone: 'fill-line-strong' },
      { x: '24', y: '8.5', width: '3', height: '3', tone: 'fill-line-strong' },
    ]);
    expect(barsOf(container).map((bar) => [bar.x, bar.width, bar.height, bar.tone])).toStrictEqual([
      ['5', '3', '3', 'fill-line-strong'],
      ['10', '3', '3', 'fill-line-strong'],
      ['15', '3', '3', 'fill-line-strong'],
      ['20', '3', '3', 'fill-line-strong'],
      ['25', '3', '3', 'fill-line-strong'],
      ['30', '3', '3', 'fill-line-strong'],
      ['35', '3', '3', 'fill-line-strong'],
      ['40', '3', '3', 'fill-line-strong'],
      ['45', '3', '3', 'fill-line-strong'],
      ['50', '3', '3', 'fill-line-strong'],
    ]);
  });

  test('[WAVEFO-BUS-U02] with sound, the bar at the right rises frame by frame and the older ones run to the left', () => {
    vi.useFakeTimers();
    browser(false);
    const { container } = render(<Waveform sample={() => 1} />);
    measure(container, 0, 31, 20);
    act(() => vi.advanceTimersByTime(16));
    const first = barsOf(container).map((bar) => [bar.height, bar.y, bar.tone]);
    act(() => vi.advanceTimersByTime(32));
    const rising = heightsOf(container);
    act(() => vi.advanceTimersByTime(16));
    const running = heightsOf(container);
    act(() => vi.advanceTimersByTime(48));
    expect(first).toStrictEqual([
      ['3', '8.5', 'fill-line-strong'],
      ['3', '8.5', 'fill-line-strong'],
      ['3', '8.5', 'fill-line-strong'],
      ['3', '8.5', 'fill-line-strong'],
      ['11.5', '4.3', 'fill-accent'],
    ]);
    expect([rising, running, heightsOf(container)]).toStrictEqual([
      ['3', '3', '3', '3', '17.9'],
      ['3', '3', '3', '17.9', '18.9'],
      ['3', '3', '17.9', '19.7', '19.9'],
    ]);
  });

  test('[WAVEFO-BUS-U03] a level above 1 stays at the top and a negative one at the least height', () => {
    vi.useFakeTimers();
    browser(false);
    let loud = 7;
    const high = render(<Waveform sample={() => loud} />).container;
    let quiet = -3;
    const low = render(<Waveform sample={() => quiet} />).container;
    measure(high, 0, 21, 20);
    measure(low, 1, 21, 20);
    act(() => vi.advanceTimersByTime(320));
    const top = [heightsOf(high), heightsOf(low)];
    loud = 0;
    quiet = 1;
    act(() => vi.advanceTimersByTime(16));
    expect([top, heightsOf(high).at(-1), heightsOf(low).at(-1)]).toStrictEqual([
      [
        ['20', '20', '20'],
        ['3', '3', '3'],
      ],
      '18.3',
      '11.5',
    ]);
  });

  test('[WAVEFO-BUS-U04] for whoever asks for less motion, the bars still follow the sound, standing in place', () => {
    vi.useFakeTimers();
    browser(true);
    let heard = 1;
    const { container } = render(<Waveform sample={() => heard} />);
    measure(container, 0, 31, 20);
    act(() => vi.advanceTimersByTime(16));
    const raised = barsOf(container).map((bar) => [bar.x, bar.height]);
    heard = 0;
    act(() => vi.advanceTimersByTime(64));
    expect([raised, barsOf(container).map((bar) => [bar.x, bar.height])]).toStrictEqual([
      [
        ['4', '7.3'],
        ['9', '9.4'],
        ['14', '11.5'],
        ['19', '9.4'],
        ['24', '5.1'],
      ],
      [
        ['4', '5.8'],
        ['9', '7.2'],
        ['14', '8.6'],
        ['19', '7.2'],
        ['24', '4.4'],
      ],
    ]);
  });

  test('[WAVEFO-BUS-U05] gone from the screen, it reads the sound no more and stops watching its size', () => {
    vi.useFakeTimers();
    browser(false);
    const reads: string[] = [];
    const view = render(
      <Waveform
        sample={() => {
          reads.push('read');
          return 0.5;
        }}
      />,
    );
    measure(view.container, 0, 31, 20);
    act(() => vi.advanceTimersByTime(48));
    const before = reads.length;
    view.unmount();
    act(() => vi.advanceTimersByTime(160));
    expect([before, reads.length, sizes.disconnected]).toStrictEqual([3, 3, 1]);
  });

  test('[WAVEFO-BUS-U06] only a drawing, hidden from screen readers, with no inline style on anything', () => {
    vi.useFakeTimers();
    browser(false);
    const { container } = render(<Waveform sample={() => 0.6} />);
    measure(container, 0, 58, 20);
    act(() => vi.advanceTimersByTime(160));
    expect([
      container.firstElementChild?.getAttribute('aria-hidden'),
      container.querySelectorAll('rect').length,
      container.querySelectorAll('[style]').length,
    ]).toStrictEqual(['true', 10, 0]);
  });
});
