import { fireEvent, render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Panel } from './panel.primitive';

const COLUMN =
  '<div class="flex min-h-full w-full flex-col"><div class="flex flex-col gap-5 py-5 motion-safe:not-in-data-frame:animate-enter">';

describe('Panel', () => {
  test('[PANEL-BUS-U01] is the content of a window, scrolling on its own with the place of the bar kept, across the whole width, entering with the app transition', () => {
    const { container } = render(
      <Panel>
        <span>um</span>
        <span>dois</span>
      </Panel>,
    );
    expect(container.innerHTML).toBe(
      `<div class="flex min-h-0 min-w-0 flex-1 flex-col"><main class="scrollbar-stable min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-6">${COLUMN}<span>um</span><span>dois</span></div></div></main></div>`,
    );
  });

  test('[PANEL-BUS-U06] reading, the content keeps to a column of limited width in the middle (a chat)', () => {
    const { container } = render(
      <Panel reading>
        <span>conversa</span>
      </Panel>,
    );
    expect(container.querySelector('main > div')?.className).toBe(
      'mx-auto max-w-3xl flex min-h-full w-full flex-col',
    );
  });

  test('[PANEL-BUS-U02] centered, puts the content in the middle of the window on both axes', () => {
    const { container } = render(
      <Panel layout="centered">
        <span>bem-vindo</span>
      </Panel>,
    );
    expect(container.querySelector('main > div > div')?.className).toBe(
      'flex flex-1 flex-col items-center justify-center gap-5 py-5 motion-safe:not-in-data-frame:animate-enter',
    );
  });

  test('[PANEL-BUS-U03] the footer sits below the scrolling area, out of it, in the same column as the content', () => {
    const { container } = render(
      <Panel footer={<span>caixa</span>} reading>
        <span>conversa</span>
      </Panel>,
    );
    const frame = container.firstElementChild;
    expect(frame?.className).toBe('flex min-h-0 min-w-0 flex-1 flex-col');
    expect(frame?.children[0]?.tagName).toBe('MAIN');
    expect(container.querySelector('main footer')).toBe(null);
    expect(frame?.children[1]?.outerHTML).toBe(
      '<div class="scrollbar-stable shrink-0 overflow-hidden px-6"><div class="mx-auto max-w-3xl w-full"><footer class="flex flex-col gap-2 pt-1 pb-4"><span>caixa</span></footer></div></div>',
    );
  });

  test('[PANEL-BUS-U04] following, starts at the end and stays there while the content grows, unless the reader scrolled up', () => {
    const observed: (() => void)[] = [];
    globalThis.ResizeObserver = class {
      constructor(callback: ResizeObserverCallback) {
        observed.push(() => callback([], this));
      }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
    const { container } = render(
      <Panel follow>
        <span>conversa</span>
      </Panel>,
    );
    const main = container.querySelector('main');
    expect(main?.scrollTop).toBe(0);
    Object.defineProperty(main, 'scrollHeight', { value: 900, configurable: true });
    Object.defineProperty(main, 'clientHeight', { value: 300, configurable: true });
    observed.forEach((grow) => grow());
    expect(main?.scrollTop).toBe(900);
    fireEvent.scroll(main ?? document, { target: { scrollTop: 100 } });
    Object.defineProperty(main, 'scrollHeight', { value: 1500, configurable: true });
    observed.forEach((grow) => grow());
    expect(main?.scrollTop).toBe(100);
  });

  test('[PANEL-BUS-U90] showing something else (another chat) goes back to the end; hidden behind a tab, it keeps its place at the end', () => {
    const observed: (() => void)[] = [];
    globalThis.ResizeObserver = class {
      constructor(callback: ResizeObserverCallback) {
        observed.push(() => callback([], this));
      }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
    const { container, rerender } = render(
      <Panel anchor="a" follow>
        <span>conversa</span>
      </Panel>,
    );
    const main = container.querySelector('main');
    Object.defineProperty(main, 'scrollHeight', { value: 900, configurable: true });
    Object.defineProperty(main, 'clientHeight', { value: 300, configurable: true });
    fireEvent.scroll(main ?? document, { target: { scrollTop: 100 } });
    rerender(
      <Panel anchor="b" follow>
        <span>outra</span>
      </Panel>,
    );
    expect(main?.scrollTop).toBe(900);
    Object.defineProperty(main, 'clientHeight', { value: 0, configurable: true });
    fireEvent.scroll(main ?? document, { target: { scrollTop: 0 } });
    Object.defineProperty(main, 'clientHeight', { value: 300, configurable: true });
    observed.forEach((grow) => grow());
    expect(main?.scrollTop).toBe(900);
  });

  test('[PANEL-BUS-U05] on the canvas, takes the background of the window (inside a side section, which has none)', () => {
    const { container } = render(
      <Panel canvas>
        <span>spec</span>
      </Panel>,
    );
    expect(container.firstElementChild?.className).toBe(
      'flex min-h-0 min-w-0 flex-1 flex-col bg-canvas',
    );
  });

  test('[PANEL-BUS-U07] scrolled up, the footer leaving (a request in its place) and coming back keeps the same scrolling area, at the same place', () => {
    const observed: (() => void)[] = [];
    globalThis.ResizeObserver = class {
      constructor(callback: ResizeObserverCallback) {
        observed.push(() => callback([], this));
      }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
    const { container, rerender } = render(
      <Panel follow footer={<span>caixa</span>}>
        <span>conversa</span>
      </Panel>,
    );
    const main = container.querySelector('main');
    Object.defineProperty(main, 'scrollHeight', { value: 900, configurable: true });
    Object.defineProperty(main, 'clientHeight', { value: 300, configurable: true });
    fireEvent.scroll(main ?? document, { target: { scrollTop: 100 } });
    rerender(
      <Panel follow>
        <span>conversa</span>
        <span>pedido</span>
      </Panel>,
    );
    expect(container.querySelector('main')).toBe(main);
    expect(container.querySelector('main')?.scrollTop).toBe(100);
    Object.defineProperty(main, 'scrollHeight', { value: 1200, configurable: true });
    observed.forEach((grow) => grow());
    expect(container.querySelector('main')?.scrollTop).toBe(100);
    rerender(
      <Panel follow footer={<span>caixa</span>}>
        <span>conversa</span>
      </Panel>,
    );
    expect(container.querySelector('main')).toBe(main);
    expect(container.querySelector('main')?.scrollTop).toBe(100);
  });

  test('[PANEL-BUS-U08] at the end, the footer leaving while the request comes in keeps it at the end, and so does the footer coming back', () => {
    const observed: (() => void)[] = [];
    globalThis.ResizeObserver = class {
      constructor(callback: ResizeObserverCallback) {
        observed.push(() => callback([], this));
      }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
    const { container, rerender } = render(
      <Panel follow footer={<span>caixa</span>}>
        <span>conversa</span>
      </Panel>,
    );
    const main = container.querySelector('main');
    Object.defineProperty(main, 'scrollHeight', { value: 900, configurable: true });
    Object.defineProperty(main, 'clientHeight', { value: 300, configurable: true });
    observed.forEach((grow) => grow());
    rerender(
      <Panel follow>
        <span>conversa</span>
        <span>pedido</span>
      </Panel>,
    );
    Object.defineProperty(main, 'scrollHeight', { value: 1200, configurable: true });
    Object.defineProperty(main, 'clientHeight', { value: 380, configurable: true });
    observed.forEach((grow) => grow());
    expect(container.querySelector('main')?.scrollTop).toBe(1200);
    rerender(
      <Panel follow footer={<span>caixa</span>}>
        <span>conversa</span>
        <span>resposta</span>
      </Panel>,
    );
    Object.defineProperty(main, 'clientHeight', { value: 300, configurable: true });
    observed.forEach((grow) => grow());
    expect(container.querySelector('main')?.scrollTop).toBe(1200);
  });

  test('[PANEL-BUS-U09] after the footer leaves and comes back, it still follows the content that grows, watching the nodes on the page', () => {
    const observed: (() => void)[] = [];
    const watched: Element[] = [];
    globalThis.ResizeObserver = class {
      constructor(callback: ResizeObserverCallback) {
        observed.push(() => callback([], this));
      }
      observe(target: Element): void {
        watched.push(target);
      }
      unobserve(): void {}
      disconnect(): void {}
    };
    const { container, rerender } = render(
      <Panel follow footer={<span>caixa</span>}>
        <span>conversa</span>
      </Panel>,
    );
    rerender(
      <Panel follow>
        <span>pedido</span>
      </Panel>,
    );
    rerender(
      <Panel follow footer={<span>caixa</span>}>
        <span>resposta</span>
      </Panel>,
    );
    const main = container.querySelector('main');
    Object.defineProperty(main, 'scrollHeight', { value: 900, configurable: true });
    Object.defineProperty(main, 'clientHeight', { value: 300, configurable: true });
    observed.forEach((grow) => grow());
    expect(main?.scrollTop).toBe(900);
    expect(watched[0]).toBe(container.querySelector('main > div'));
    expect(watched[1]).toBe(main);
  });

  test('[PANEL-BUS-U10] at the end, the footer leaving never sends it to the top', () => {
    const observed: (() => void)[] = [];
    globalThis.ResizeObserver = class {
      constructor(callback: ResizeObserverCallback) {
        observed.push(() => callback([], this));
      }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
    const { container, rerender } = render(
      <Panel follow footer={<span>caixa</span>}>
        <span>conversa</span>
      </Panel>,
    );
    const main = container.querySelector('main');
    Object.defineProperty(main, 'scrollHeight', { value: 900, configurable: true });
    Object.defineProperty(main, 'clientHeight', { value: 300, configurable: true });
    observed.forEach((grow) => grow());
    rerender(
      <Panel follow>
        <span>conversa</span>
      </Panel>,
    );
    expect(container.querySelector('main')?.scrollTop).not.toBe(0);
    expect(container.querySelector('main')?.scrollTop).toBe(900);
  });
});
