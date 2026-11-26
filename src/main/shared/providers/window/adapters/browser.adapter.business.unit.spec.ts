import { describe, expect, test } from 'vitest';
import { BrowserAdapter, type ControllableWindow, type WindowSource } from './browser.adapter';

interface FakeWindow extends ControllableWindow {
  readonly calls: string[];
}

/** Uma janela de mentira: registra o que pediram a ela e lembra se está maximizada. */
function fakeWindow(maximized: boolean): FakeWindow {
  const calls: string[] = [];
  let current = maximized;
  return {
    calls,
    minimize: () => {
      calls.push('minimize');
    },
    maximize: () => {
      calls.push('maximize');
      current = true;
    },
    unmaximize: () => {
      calls.push('unmaximize');
      current = false;
    },
    close: () => {
      calls.push('close');
    },
    isMaximized: () => current,
  };
}

function sourceOf(window?: ControllableWindow): WindowSource {
  return { current: () => window };
}

const NO_WINDOW = { ok: false, error: { code: 'no-window', message: 'Não há janela aberta.' } };

describe('BrowserAdapter', () => {
  test('[BROWSR-BUS-U01] minimizes the window and reports whether it is maximized', () => {
    const window = fakeWindow(true);
    expect(new BrowserAdapter(sourceOf(window)).minimize()).toStrictEqual({
      ok: true,
      value: { maximized: true },
    });
    expect(window.calls).toStrictEqual(['minimize']);
  });

  test('[BROWSR-BUS-U02] maximizes a restored window', () => {
    const window = fakeWindow(false);
    expect(new BrowserAdapter(sourceOf(window)).toggleMaximize()).toStrictEqual({
      ok: true,
      value: { maximized: true },
    });
    expect(window.calls).toStrictEqual(['maximize']);
  });

  test('[BROWSR-BUS-U03] restores a maximized window', () => {
    const window = fakeWindow(true);
    expect(new BrowserAdapter(sourceOf(window)).toggleMaximize()).toStrictEqual({
      ok: true,
      value: { maximized: false },
    });
    expect(window.calls).toStrictEqual(['unmaximize']);
  });

  test('[BROWSR-BUS-U04] closes the window and reports its last state', () => {
    const window = fakeWindow(false);
    expect(new BrowserAdapter(sourceOf(window)).close()).toStrictEqual({
      ok: true,
      value: { maximized: false },
    });
    expect(window.calls).toStrictEqual(['close']);
  });

  test('[BROWSR-BUS-U05] the state only reads the window, without acting on it', () => {
    const maximized = fakeWindow(true);
    const restored = fakeWindow(false);
    expect(new BrowserAdapter(sourceOf(maximized)).state()).toStrictEqual({
      ok: true,
      value: { maximized: true },
    });
    expect(new BrowserAdapter(sourceOf(restored)).state()).toStrictEqual({
      ok: true,
      value: { maximized: false },
    });
    expect([maximized.calls, restored.calls]).toStrictEqual([[], []]);
  });

  test('[BROWSR-BUS-U06] without an open window every operation fails with no-window', () => {
    const adapter = new BrowserAdapter(sourceOf());
    expect([
      adapter.minimize(),
      adapter.toggleMaximize(),
      adapter.close(),
      adapter.state(),
    ]).toStrictEqual([NO_WINDOW, NO_WINDOW, NO_WINDOW, NO_WINDOW]);
  });

  test('[BROWSR-BUS-U07] asks the source for the window on every operation', () => {
    const windows = [fakeWindow(false), fakeWindow(true)];
    const source: WindowSource = { current: () => windows.shift() };
    const adapter = new BrowserAdapter(source);
    expect([adapter.state(), adapter.state(), adapter.state()]).toStrictEqual([
      { ok: true, value: { maximized: false } },
      { ok: true, value: { maximized: true } },
      NO_WINDOW,
    ]);
  });
});
