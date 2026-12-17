import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { hostEvents } from '../../../../../shared/contracts/host.contract';
import { remotesEvents } from '../../../../../shared/contracts/remotes.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { MachineView } from '../../../../../shared/schemas/remote.schema';
import { useFleet } from './use-fleet.hook';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** Os avisos que a ponte reparte. */
const bus = new Bus();

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

const GB = 1024 ** 3;
const calm = { cpu: 12, cores: 8, memory: { used: 10 * GB, total: 32 * GB } };
const busy = { cpu: 97, cores: 8, memory: { used: 30 * GB, total: 32 * GB } };
const server = { id: 'srv-1', name: 'notebook', version: '0.0.6', build: 'abc' };

const local: MachineView = {
  id: 'local',
  name: 'notebook',
  local: true,
  address: null,
  state: 'connected',
  error: null,
  server,
  usage: calm,
  focused: true,
};

const farm: MachineView = {
  id: 'fazenda',
  name: 'Fazenda',
  local: false,
  address: 'ana@fazenda',
  state: 'connected',
  error: null,
  server: { ...server, id: 'srv-2', name: 'fazenda' },
  usage: busy,
  focused: false,
};

/** Uma máquina como o hook a entrega: sem o uso nem o foco. */
function plain({ usage: _usage, focused: _focused, ...machine }: MachineView) {
  return machine;
}

/** A ponte de verdade, com as respostas por canal (mudáveis) e cada chamada anotada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  localStorage.clear();
  const calls: Call[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (channel, input) => {
      calls.push({ channel, input });
      return Promise.resolve(answers[channel]);
    },
    bus.subscribe,
  );
  return calls;
}

/** Deixa as respostas pendentes da ponte chegarem e o estado se acertar. */
async function settle(): Promise<void> {
  await act(() => Promise.resolve());
  await act(() => Promise.resolve());
  await act(() => Promise.resolve());
}

/** As máquinas que o processo principal diz, e o foco que ele aceita. */
function overview(machines: readonly MachineView[]): Record<string, unknown> {
  return {
    'remotes:overview': ok({ machines }),
    'remotes:focus': ok({ machine: 'any' }),
  };
}

describe('useFleet', () => {
  test('[USEFLE-BUS-U01] opens on the local machine at once, tells the main process, and lists the machines without the usage, which goes to the gauges', async () => {
    const calls = mainAnswering(overview([local]));
    const { result } = renderHook(() => useFleet());
    expect(result.current.status).toBe('loading');
    expect(result.current.focused).toBe('local');
    expect(result.current.list).toStrictEqual([]);
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.list).toStrictEqual([plain(local)]);
    expect(result.current.several).toBe(false);
    expect(result.current.entry).toBe(undefined);
    expect([...result.current.gauges.read()]).toStrictEqual([['local', { usage: calm }]]);
    expect(calls).toStrictEqual([
      { channel: 'remotes:focus', input: { machine: 'local' } },
      { channel: 'remotes:overview', input: {} },
    ]);
    await waitFor(() => expect(localStorage.getItem('verbo-ade.machine')).toBe('local'));
  });

  test('[USEFLE-BUS-U02] a remote machine remembered on this device is focused again on opening, and only shows once the main process took it', async () => {
    const calls = mainAnswering(overview([local, farm]));
    localStorage.setItem('verbo-ade.machine', 'fazenda');
    const { result } = renderHook(() => useFleet());
    expect(result.current.focused).toBe(undefined);
    await waitFor(() => expect(result.current.focused).toBe('fazenda'));
    expect(result.current.several).toBe(true);
    expect(calls.filter((call) => call.channel === 'remotes:focus').at(-1)).toStrictEqual({
      channel: 'remotes:focus',
      input: { machine: 'fazenda' },
    });
    expect(localStorage.getItem('verbo-ade.machine')).toBe('fazenda');
  });

  test('[USEFLE-BUS-U03] focusing another machine takes the tree off first, asks the main process, then lets it mount with what to do on arrival, and remembers it', async () => {
    const calls = mainAnswering(overview([local, farm]));
    const { result } = renderHook(() => useFleet());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    act(() => result.current.focus('fazenda', { kind: 'context', key: '/srv/loja' }));
    expect(result.current.focused).toBe(undefined);
    await waitFor(() => expect(result.current.focused).toBe('fazenda'));
    expect(result.current.entry).toStrictEqual({ kind: 'context', key: '/srv/loja' });
    expect(calls.filter((call) => call.channel === 'remotes:focus')).toStrictEqual([
      { channel: 'remotes:focus', input: { machine: 'local' } },
      { channel: 'remotes:focus', input: { machine: 'fazenda' } },
    ]);
    expect(localStorage.getItem('verbo-ade.machine')).toBe('fazenda');
    act(() => result.current.focus('fazenda', { kind: 'open' }));
    expect(result.current.focused).toBe('fazenda');
    expect(result.current.entry).toStrictEqual({ kind: 'context', key: '/srv/loja' });
  });

  test('[USEFLE-BUS-U04] a machine the main process refuses while it is on the list gives way to the local one, for good', async () => {
    const answers = overview([local, farm]);
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useFleet());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    answers['remotes:focus'] = fail({ code: 'not-found', message: 'Não existe.' });
    act(() => result.current.focus('fazenda'));
    await waitFor(() => expect(result.current.focused).toBe('local'));
    expect(calls.filter((call) => call.channel === 'remotes:focus')).toStrictEqual([
      { channel: 'remotes:focus', input: { machine: 'local' } },
      { channel: 'remotes:focus', input: { machine: 'fazenda' } },
      { channel: 'remotes:focus', input: { machine: 'local' } },
    ]);
    act(() => bus.emit(remotesEvents.changed.channel, {}));
    await act(() => Promise.resolve());
    expect(result.current.focused).toBe('local');
    expect(localStorage.getItem('verbo-ade.machine')).toBe('local');
  });

  test('[USEFLE-BUS-U05] the machine in focus leaving the list (removed) gives way to the local one', async () => {
    const answers = overview([local, farm]);
    mainAnswering(answers);
    const { result } = renderHook(() => useFleet());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    act(() => result.current.focus('fazenda'));
    await waitFor(() => expect(result.current.focused).toBe('fazenda'));
    answers['remotes:overview'] = ok({ machines: [local] });
    act(() => bus.emit(remotesEvents.changed.channel, {}));
    await waitFor(() => expect(result.current.focused).toBe('local'));
    expect(result.current.list).toStrictEqual([plain(local)]);
    expect(result.current.several).toBe(false);
    expect(localStorage.getItem('verbo-ade.machine')).toBe('local');
  });

  test('[USEFLE-BUS-U06] a remembered machine the main process does not know yet waits on the local one, is not forgotten, and gets the focus when it shows up', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const answers: Record<string, unknown> = {
      'remotes:overview': ok({ machines: [local] }),
      'remotes:focus': ok({ machine: 'any' }),
    };
    mainAnswering(answers);
    localStorage.setItem('verbo-ade.machine', 'fazenda');
    const { result } = renderHook(() => useFleet());
    await settle();
    act(() => vi.advanceTimersByTime(2000));
    await settle();
    expect(result.current.focused).toBe('local');
    expect(localStorage.getItem('verbo-ade.machine')).toBe('fazenda');
    answers['remotes:overview'] = ok({ machines: [local, farm] });
    act(() => bus.emit(remotesEvents.changed.channel, {}));
    await settle();
    expect(result.current.focused).toBe('fazenda');
    expect(localStorage.getItem('verbo-ade.machine')).toBe('fazenda');
  });

  test('[USEFLE-BUS-U07] with nobody to tell the machines (the web mode), only the local one exists, and its tree mounts all the same', async () => {
    const calls = mainAnswering({});
    const { result } = renderHook(() => useFleet());
    await waitFor(() => expect(result.current.status).toBe('unavailable'));
    expect(result.current.focused).toBe('local');
    expect(result.current.list).toStrictEqual([]);
    expect(result.current.several).toBe(false);
    expect([...result.current.gauges.read()]).toStrictEqual([]);
    expect(calls.map((call) => call.channel)).toStrictEqual(['remotes:focus', 'remotes:overview']);
  });

  test('[USEFLE-BUS-U08] reads again every two seconds and on remotes:changed; a reading where only the usage changed keeps the same list and tells only the gauges', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const answers = overview([local, farm]);
    const calls = mainAnswering(answers);
    const { result, unmount } = renderHook(() => useFleet());
    await act(() => Promise.resolve());
    await act(() => Promise.resolve());
    const first = result.current.list;
    expect(first).toStrictEqual([plain(local), plain(farm)]);
    const heard: number[] = [];
    const off = result.current.gauges.subscribe(() => heard.push(heard.length));
    answers['remotes:overview'] = ok({ machines: [{ ...local, usage: busy }, farm] });
    act(() => vi.advanceTimersByTime(2000));
    await act(() => Promise.resolve());
    await act(() => Promise.resolve());
    expect(result.current.list).toBe(first);
    expect(result.current.gauges.read().get('local')).toStrictEqual({ usage: busy });
    expect(heard).toStrictEqual([0]);
    answers['remotes:overview'] = ok({
      machines: [
        { ...local, usage: busy },
        { ...farm, state: 'offline', usage: null },
      ],
    });
    act(() => bus.emit(remotesEvents.changed.channel, {}));
    await act(() => Promise.resolve());
    await act(() => Promise.resolve());
    expect(result.current.list).toStrictEqual([plain(local), { ...plain(farm), state: 'offline' }]);
    expect(result.current.gauges.read().get('fazenda')).toStrictEqual({ usage: null });
    expect(heard).toStrictEqual([0, 1]);
    off();
    unmount();
    vi.advanceTimersByTime(6000);
    bus.emit(remotesEvents.changed.channel, {});
    expect(calls.filter((call) => call.channel === 'remotes:overview')).toHaveLength(3);
  });

  test('[USEFLE-BUS-U09] a reading that fails after one that came keeps the machines read before', async () => {
    const answers = overview([local, farm]);
    mainAnswering(answers);
    const { result } = renderHook(() => useFleet());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    answers['remotes:overview'] = fail({ code: 'io-failed', message: 'caiu' });
    act(() => result.current.reload());
    await act(() => Promise.resolve());
    await act(() => Promise.resolve());
    expect(result.current.status).toBe('ready');
    expect(result.current.list).toStrictEqual([plain(local), plain(farm)]);
  });

  test('[USEFLE-BUS-U10] a remembered remote that is out of reach on opening leaves the app on the local machine at once, is not forgotten, and gets the focus when it connects, if the person chose nothing meanwhile', async () => {
    const down: MachineView = { ...farm, state: 'offline', error: 'ssh: timed out', usage: null };
    const answers = overview([local, down]);
    const calls = mainAnswering(answers);
    localStorage.setItem('verbo-ade.machine', 'fazenda');
    const { result } = renderHook(() => useFleet());
    expect(result.current.focused).toBe(undefined);
    await settle();
    expect(result.current.focused).toBe('local');
    expect(localStorage.getItem('verbo-ade.machine')).toBe('fazenda');
    expect(calls.filter((call) => call.channel === 'remotes:focus')).toStrictEqual([
      { channel: 'remotes:focus', input: { machine: 'local' } },
    ]);
    answers['remotes:overview'] = ok({ machines: [local, farm] });
    act(() => bus.emit(remotesEvents.changed.channel, {}));
    await settle();
    expect(result.current.focused).toBe('fazenda');
    expect(localStorage.getItem('verbo-ade.machine')).toBe('fazenda');
  });

  test('[USEFLE-BUS-U11] any choice of the person (a press, a key, or picking the machine where they are) gives up on the pending switch: the remote connecting later does not pull them out of the local one', async () => {
    const down: MachineView = { ...farm, state: 'stopped', usage: null };
    const answers = overview([local, down]);
    const calls = mainAnswering(answers);
    localStorage.setItem('verbo-ade.machine', 'fazenda');
    const pressed = renderHook(() => useFleet());
    await settle();
    expect(pressed.result.current.focused).toBe('local');
    act(() => {
      window.dispatchEvent(new Event('pointerdown'));
    });
    await settle();
    expect(localStorage.getItem('verbo-ade.machine')).toBe('local');
    answers['remotes:overview'] = ok({ machines: [local, farm] });
    act(() => bus.emit(remotesEvents.changed.channel, {}));
    await settle();
    expect(pressed.result.current.focused).toBe('local');
    pressed.unmount();
    answers['remotes:overview'] = ok({ machines: [local, down] });
    localStorage.setItem('verbo-ade.machine', 'fazenda');
    const typed = renderHook(() => useFleet());
    await settle();
    act(() => {
      window.dispatchEvent(new Event('keydown'));
    });
    typed.unmount();
    localStorage.setItem('verbo-ade.machine', 'fazenda');
    const picked = renderHook(() => useFleet());
    await settle();
    act(() => picked.result.current.focus('local'));
    answers['remotes:overview'] = ok({ machines: [local, farm] });
    act(() => bus.emit(remotesEvents.changed.channel, {}));
    await settle();
    expect(picked.result.current.focused).toBe('local');
    expect(localStorage.getItem('verbo-ade.machine')).toBe('local');
    expect(
      calls.filter((call) => call.channel === 'remotes:focus').map((call) => call.input),
    ).toStrictEqual([{ machine: 'local' }, { machine: 'local' }, { machine: 'local' }]);
  });

  test('[USEFLE-BUS-U12] on opening, a remembered remote still connecting is waited for a moment with nothing mounted: it connecting in time opens the app on it; past two samples, the app opens on the local one', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const trying: MachineView = { ...farm, state: 'connecting', usage: null };
    const answers = overview([local, trying]);
    mainAnswering(answers);
    localStorage.setItem('verbo-ade.machine', 'fazenda');
    const slow = renderHook(() => useFleet());
    await settle();
    expect(slow.result.current.focused).toBe(undefined);
    act(() => bus.emit(remotesEvents.changed.channel, {}));
    await settle();
    expect(slow.result.current.focused).toBe(undefined);
    act(() => vi.advanceTimersByTime(2000));
    await settle();
    expect(slow.result.current.focused).toBe('local');
    expect(localStorage.getItem('verbo-ade.machine')).toBe('fazenda');
    slow.unmount();
    const quick = renderHook(() => useFleet());
    await settle();
    expect(quick.result.current.focused).toBe(undefined);
    answers['remotes:overview'] = ok({ machines: [local, farm] });
    act(() => bus.emit(remotesEvents.changed.channel, {}));
    await settle();
    expect(quick.result.current.focused).toBe('fazenda');
    quick.unmount();
  });

  test('[USEFLE-BUS-U13] when the main process says the focus is on another machine than the one shown, the interface goes by it; a reading asked before the last focus request does not count', async () => {
    const waiting: (() => void)[] = [];
    const told: { machines: readonly MachineView[] } = { machines: [local, farm] };
    const calls: Call[] = [];
    localStorage.clear();
    const own: Record<string, () => Promise<unknown>> = {
      'remotes:overview': () => {
        const { machines } = told;
        return new Promise((resolve) => {
          waiting.push(() => resolve(ok({ machines })));
        });
      },
      'remotes:focus': () => Promise.resolve(ok({ machine: 'any' })),
    };
    window.verbo = bridgeOf(
      verboContracts,
      (channel, input) => {
        calls.push({ channel, input });
        return own[channel]?.() ?? Promise.resolve();
      },
      bus.subscribe,
    );
    const release = (): void => waiting.splice(0).forEach((answer) => answer());
    const { result } = renderHook(() => useFleet());
    release();
    await settle();
    act(() => result.current.reload());
    act(() => result.current.focus('fazenda'));
    await settle();
    expect(result.current.focused).toBe('fazenda');
    release();
    await settle();
    expect(result.current.focused).toBe('fazenda');
    told.machines = [
      { ...local, focused: false },
      { ...farm, focused: true },
    ];
    act(() => result.current.reload());
    release();
    await settle();
    expect(result.current.focused).toBe('fazenda');
    told.machines = [local, farm];
    act(() => bus.emit(hostEvents.restored.channel, {}));
    release();
    await settle();
    expect(result.current.focused).toBe('local');
    expect(localStorage.getItem('verbo-ade.machine')).toBe('local');
    expect(
      calls.filter((call) => call.channel === 'remotes:focus').map((call) => call.input),
    ).toStrictEqual([{ machine: 'local' }, { machine: 'fazenda' }, { machine: 'local' }]);
  });

  test('[USEFLE-BUS-U14] while a switch waits for the main process, arriving tells where the focus goes; before it and once it is taken, arriving is undefined', async () => {
    const answers = overview([local, farm]);
    mainAnswering(answers);
    const { result } = renderHook(() => useFleet());
    expect(result.current.arriving).toBe(undefined);
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.arriving).toBe(undefined);
    const taken = Promise.withResolvers<unknown>();
    answers['remotes:focus'] = taken.promise;
    act(() => result.current.focus('fazenda', { kind: 'context', key: '/srv/loja' }));
    expect(result.current.focused).toBe(undefined);
    expect(result.current.arriving).toBe('fazenda');
    await settle();
    expect(result.current.focused).toBe(undefined);
    expect(result.current.arriving).toBe('fazenda');
    expect(result.current.entry).toStrictEqual({ kind: 'context', key: '/srv/loja' });
    await act(() => taken.resolve(ok({ machine: 'fazenda' })));
    await waitFor(() => expect(result.current.focused).toBe('fazenda'));
    expect(result.current.arriving).toBe(undefined);
  });

  test('[USEFLE-BUS-U15] a switch the main process refuses arrives at the local machine instead, then nothing is arriving; picking the machine already in focus is no switch', async () => {
    const answers = overview([local, farm]);
    mainAnswering(answers);
    const { result } = renderHook(() => useFleet());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    act(() => result.current.focus('local'));
    expect(result.current.focused).toBe('local');
    expect(result.current.arriving).toBe(undefined);
    const back = Promise.withResolvers<unknown>();
    answers['remotes:focus'] = fail({ code: 'not-found', message: 'Não existe.' });
    act(() => result.current.focus('fazenda'));
    answers['remotes:focus'] = back.promise;
    expect(result.current.arriving).toBe('fazenda');
    await waitFor(() => expect(result.current.arriving).toBe('local'));
    expect(result.current.focused).toBe(undefined);
    await act(() => back.resolve(ok({ machine: 'local' })));
    await waitFor(() => expect(result.current.focused).toBe('local'));
    expect(result.current.arriving).toBe(undefined);
  });

  test('[USEFLE-BUS-U16] on opening, waiting for the remembered remote is no switch: nothing is arriving until it shows connected, and nothing once it is taken', async () => {
    const answers = overview([local, farm]);
    mainAnswering(answers);
    localStorage.setItem('verbo-ade.machine', 'fazenda');
    const listed = Promise.withResolvers<unknown>();
    answers['remotes:overview'] = listed.promise;
    const { result } = renderHook(() => useFleet());
    await settle();
    expect(result.current.focused).toBe(undefined);
    expect(result.current.arriving).toBe(undefined);
    await act(() => listed.resolve(ok({ machines: [local, farm] })));
    await waitFor(() => expect(result.current.focused).toBe('fazenda'));
    expect(result.current.arriving).toBe(undefined);
  });

  test('[USEFLE-BUS-U17] the limits and the accounts of a machine go to the gauges with its usage: a reading where only they changed keeps the same list', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const jobs = {
      tests: { limit: 2, occupancy: { running: 1, queued: 0 } },
      sandboxes: { limit: null, occupancy: { running: 0, queued: 0 } },
    };
    const accounts = [
      { kind: 'code-host', id: 'github-t1', host: 'github', login: 'ana' },
    ] as const;
    const answers = overview([local, { ...farm, jobs }]);
    mainAnswering(answers);
    const { result } = renderHook(() => useFleet());
    await act(() => Promise.resolve());
    await act(() => Promise.resolve());
    const first = result.current.list;
    expect(first).toStrictEqual([plain(local), plain(farm)]);
    expect(result.current.gauges.read().get('fazenda')).toStrictEqual({ usage: farm.usage, jobs });
    const heard: number[] = [];
    const off = result.current.gauges.subscribe(() => heard.push(heard.length));
    answers['remotes:overview'] = ok({
      machines: [local, { ...farm, jobs, accounts: [...accounts] }],
    });
    act(() => vi.advanceTimersByTime(2000));
    await act(() => Promise.resolve());
    await act(() => Promise.resolve());
    expect(result.current.list).toBe(first);
    expect(result.current.gauges.read().get('fazenda')).toStrictEqual({
      usage: farm.usage,
      jobs,
      accounts: [...accounts],
    });
    expect(heard).toStrictEqual([0]);
    off();
  });
});
