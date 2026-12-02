import { describe, expect, test } from 'vitest';
import {
  ElectronUpdaterAdapter,
  type Feed,
  type FeedEvents,
  type Installation,
} from './electron-updater.adapter';

const WINDOWS: Installation = {
  version: '1.0.0',
  packaged: true,
  platform: 'win32',
  appImage: undefined,
};
const APPIMAGE: Installation = {
  version: '1.0.0',
  packaged: true,
  platform: 'linux',
  appImage: '/home/x/Apps/verbo-ade-x86_64.AppImage',
};
const IDLE = { status: 'idle', current: '1.0.0', version: null, progress: null, detail: null };
const DISABLED = { ...IDLE, status: 'disabled' };

/** O que uma procura faz no electron-updater de mentira: avisa o que quiser e acaba (ou falha). */
type Search = (events: FeedEvents | undefined) => Promise<unknown>;

/** Uma procura que acaba sem aviso nenhum. */
const QUIET: Search = () => Promise.resolve(null);

/** Um instalador que roda sem reclamar. */
function installing(): void {
  // Nada a fazer.
}

/**
 * Um electron-updater de mentira: guarda os avisos que o adapter ligou (para a spec dispará-los) e
 * anota o que pediram a ele; cada procura roda a próxima do roteiro (sem roteiro, não acha nada).
 */
function fakeFeed(searches: Search[] = [], install: () => void = installing) {
  const calls: string[] = [];
  const listeners: FeedEvents[] = [];
  const feed: Feed = {
    listen: (events, installOnQuit) => {
      listeners.push(events);
      calls.push(`listen:${String(installOnQuit)}`);
    },
    check: () => {
      calls.push('check');
      return (searches.shift() ?? QUIET)(listeners[0]);
    },
    install: () => {
      calls.push('install');
      install();
    },
  };
  return { feed, calls, listeners };
}

/** Uma procura que acha a versão dada e já a deixa baixada. */
function downloading(version: string): Search {
  return (events) => {
    events?.checking();
    events?.available(version);
    events?.progress(41.6);
    events?.downloaded(version);
    return Promise.resolve(null);
  };
}

describe('ElectronUpdaterAdapter', () => {
  test('[ELUPD-BUS-U01] the installed Windows app starts with nothing new and installs only when asked', () => {
    const { feed, calls } = fakeFeed();
    const adapter = new ElectronUpdaterAdapter(feed, WINDOWS);
    expect(adapter.state()).toStrictEqual({ ok: true, value: IDLE });
    expect(calls).toStrictEqual(['listen:false']);
  });

  test('[ELUPD-BUS-U02] an AppImage also updates itself, and installs the download when the app closes', () => {
    const { feed, calls } = fakeFeed();
    const adapter = new ElectronUpdaterAdapter(feed, APPIMAGE);
    expect(adapter.state()).toStrictEqual({ ok: true, value: IDLE });
    expect(calls).toStrictEqual(['listen:true']);
  });

  test('[ELUPD-BUS-U03] in development the update is disabled: nothing listens and nothing is searched', async () => {
    const { feed, calls } = fakeFeed();
    const adapter = new ElectronUpdaterAdapter(feed, { ...WINDOWS, packaged: false });
    expect(adapter.state()).toStrictEqual({ ok: true, value: DISABLED });
    expect(await adapter.check()).toStrictEqual({ ok: true, value: DISABLED });
    expect(calls).toStrictEqual([]);
  });

  test('[ELUPD-BUS-U04] Linux outside an AppImage and macOS do not update themselves', () => {
    const linux = fakeFeed();
    const mac = fakeFeed();
    const loose = new ElectronUpdaterAdapter(linux.feed, { ...APPIMAGE, appImage: undefined });
    const darwin = new ElectronUpdaterAdapter(mac.feed, { ...WINDOWS, platform: 'darwin' });
    expect(loose.state()).toStrictEqual({ ok: true, value: DISABLED });
    expect(darwin.state()).toStrictEqual({ ok: true, value: DISABLED });
    expect([...linux.calls, ...mac.calls]).toStrictEqual([]);
  });

  test('[ELUPD-BUS-U05] a search that finds nothing goes back to idle, with or without a notice', async () => {
    const { feed, calls } = fakeFeed([
      (events) => {
        events?.checking();
        events?.latest();
        return Promise.resolve(null);
      },
    ]);
    const adapter = new ElectronUpdaterAdapter(feed, WINDOWS);
    expect(await adapter.check()).toStrictEqual({ ok: true, value: IDLE });
    expect(await adapter.check()).toStrictEqual({ ok: true, value: IDLE });
    expect(calls).toStrictEqual(['listen:false', 'check', 'check']);
  });

  test('[ELUPD-BUS-U06] a version found is downloaded on its own: the state follows the notices', () => {
    const { feed, listeners } = fakeFeed();
    const adapter = new ElectronUpdaterAdapter(feed, WINDOWS);
    listeners[0]?.checking();
    expect(adapter.state()).toStrictEqual({ ok: true, value: { ...IDLE, status: 'checking' } });
    listeners[0]?.available('1.1.0');
    expect(adapter.state()).toStrictEqual({
      ok: true,
      value: { ...IDLE, status: 'downloading', version: '1.1.0', progress: 0 },
    });
    listeners[0]?.progress(41.6);
    expect(adapter.state()).toStrictEqual({
      ok: true,
      value: { ...IDLE, status: 'downloading', version: '1.1.0', progress: 42 },
    });
    listeners[0]?.downloaded('1.1.0');
    expect(adapter.state()).toStrictEqual({
      ok: true,
      value: { ...IDLE, status: 'ready', version: '1.1.0' },
    });
  });

  test('[ELUPD-BUS-U07] the progress stays between 0 and 100', () => {
    const { feed, listeners } = fakeFeed();
    const adapter = new ElectronUpdaterAdapter(feed, WINDOWS);
    listeners[0]?.available('1.1.0');
    listeners[0]?.progress(100.4);
    expect(adapter.state()).toStrictEqual({
      ok: true,
      value: { ...IDLE, status: 'downloading', version: '1.1.0', progress: 100 },
    });
    listeners[0]?.progress(-3);
    expect(adapter.state()).toStrictEqual({
      ok: true,
      value: { ...IDLE, status: 'downloading', version: '1.1.0', progress: 0 },
    });
  });

  test('[ELUPD-BUS-U08] a search that fails says why, and the next one tries again', async () => {
    const { feed, calls } = fakeFeed([() => Promise.reject(new Error('net::ERR_INTERNET'))]);
    const adapter = new ElectronUpdaterAdapter(feed, WINDOWS);
    expect(await adapter.check()).toStrictEqual({
      ok: true,
      value: { ...IDLE, status: 'failed', detail: 'net::ERR_INTERNET' },
    });
    expect(await adapter.check()).toStrictEqual({ ok: true, value: IDLE });
    expect(calls).toStrictEqual(['listen:false', 'check', 'check']);
  });

  test('[ELUPD-BUS-U09] a download that fails keeps the version and says why, and a new search clears it', () => {
    const { feed, listeners } = fakeFeed();
    const adapter = new ElectronUpdaterAdapter(feed, WINDOWS);
    listeners[0]?.checking();
    listeners[0]?.available('1.1.0');
    listeners[0]?.progress(12);
    listeners[0]?.failed('sha512 checksum mismatch');
    expect(adapter.state()).toStrictEqual({
      ok: true,
      value: { ...IDLE, status: 'failed', version: '1.1.0', detail: 'sha512 checksum mismatch' },
    });
    listeners[0]?.checking();
    expect(adapter.state()).toStrictEqual({
      ok: true,
      value: { ...IDLE, status: 'checking' },
    });
  });

  test('[ELUPD-BUS-U10] with a version on the way or ready, nothing is searched again', async () => {
    const { feed, calls, listeners } = fakeFeed([downloading('1.1.0')]);
    const adapter = new ElectronUpdaterAdapter(feed, WINDOWS);
    const ready = { ...IDLE, status: 'ready', version: '1.1.0' };
    expect(await adapter.check()).toStrictEqual({ ok: true, value: ready });
    expect(await adapter.check()).toStrictEqual({ ok: true, value: ready });
    listeners[0]?.failed('tarde demais');
    listeners[0]?.latest();
    expect(adapter.state()).toStrictEqual({ ok: true, value: ready });
    expect(calls).toStrictEqual(['listen:false', 'check']);
  });

  test('[ELUPD-BUS-U11] while one search runs, another does not start', async () => {
    const { feed, calls } = fakeFeed();
    const adapter = new ElectronUpdaterAdapter(feed, WINDOWS);
    const first = adapter.check();
    expect(await adapter.check()).toStrictEqual({
      ok: true,
      value: { ...IDLE, status: 'checking' },
    });
    expect(await first).toStrictEqual({ ok: true, value: IDLE });
    expect(calls).toStrictEqual(['listen:false', 'check']);
  });

  test('[ELUPD-BUS-U12] installing restarts the app only with a version ready', async () => {
    const { feed, calls } = fakeFeed([downloading('1.1.0')]);
    const adapter = new ElectronUpdaterAdapter(feed, WINDOWS);
    expect(adapter.install()).toStrictEqual({
      ok: false,
      error: { code: 'update-not-ready', message: 'Nenhuma atualização baixada para instalar.' },
    });
    await adapter.check();
    expect(adapter.install()).toStrictEqual({ ok: true, value: true });
    expect(calls).toStrictEqual(['listen:false', 'check', 'install']);
  });

  test('[ELUPD-BUS-U13] an installer that does not start fails with what it said', async () => {
    const broken = fakeFeed([downloading('1.1.0')], () => {
      throw new Error('spawn EACCES');
    });
    const adapter = new ElectronUpdaterAdapter(broken.feed, APPIMAGE);
    await adapter.check();
    expect(adapter.install()).toStrictEqual({
      ok: false,
      error: { code: 'update-failed', message: 'spawn EACCES' },
    });
  });
});
