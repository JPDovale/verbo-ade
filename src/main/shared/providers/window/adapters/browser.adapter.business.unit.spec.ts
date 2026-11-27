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

/** O diálogo de pasta que só devolve a resposta dada (ou falha). */
type Dialog = WindowSource['openFolder'];

const CANCELED: Dialog = () => Promise.resolve({ canceled: true, filePaths: [] });

/** Um diálogo que quebra (sem o portal do sistema, por exemplo). */
const BROKEN: Dialog = () => Promise.reject(new Error('sem portal'));

function sourceOf(window?: ControllableWindow, openFolder: Dialog = CANCELED): WindowSource {
  return { current: () => window, openFolder };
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
    const source: WindowSource = { current: () => windows.shift(), openFolder: CANCELED };
    const adapter = new BrowserAdapter(source);
    expect([adapter.state(), adapter.state(), adapter.state()]).toStrictEqual([
      { ok: true, value: { maximized: false } },
      { ok: true, value: { maximized: true } },
      NO_WINDOW,
    ]);
  });

  test('[BROWSR-BUS-U08] the folder dialog answers the chosen folder, or null when canceled', async () => {
    const titles: string[] = [];
    const chosen: Dialog = (title) => {
      titles.push(title);
      return Promise.resolve({ canceled: false, filePaths: ['/home/ana/loja'] });
    };
    expect(
      await new BrowserAdapter(sourceOf(fakeWindow(false), chosen)).chooseFolder('Abrir'),
    ).toStrictEqual({
      ok: true,
      value: '/home/ana/loja',
    });
    expect(
      await new BrowserAdapter(sourceOf(fakeWindow(false))).chooseFolder('Abrir'),
    ).toStrictEqual({
      ok: true,
      value: null,
    });
    expect(titles).toStrictEqual(['Abrir']);
  });

  test('[BROWSR-BUS-U09] without a window, or with a dialog that breaks, the folder dialog fails', async () => {
    expect([
      await new BrowserAdapter(sourceOf()).chooseFolder('Abrir'),
      await new BrowserAdapter(sourceOf(fakeWindow(false), BROKEN)).chooseFolder('Abrir'),
    ]).toStrictEqual([
      NO_WINDOW,
      { ok: false, error: { code: 'dialog-failed', message: 'sem portal' } },
    ]);
  });
});
