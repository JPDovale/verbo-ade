import { createElement, type ReactNode } from 'react';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { hostEvents } from '../../../../../shared/contracts/host.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useFolders } from './use-folders.hook';
import { type Moved, useMoved } from './use-moved.hook';
import { usePicker } from './use-picker.hook';

afterEach(cleanup);

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

/** A ponte de verdade, com o servidor respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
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

/** A árvore de uma máquina remota: a pasta é pedida ao seletor do app, que responde `answer`. */
function remote(answer: string | null, asked: string[]) {
  const ask = (title: string): Promise<string | null> => {
    asked.push(title);
    return Promise.resolve(answer);
  };
  return function Remote({ children }: { readonly children: ReactNode }) {
    const { Provider } = usePicker();
    return createElement(Provider, { value: ask }, children);
  };
}

/** A ponte com o servidor que responde cada chamada só quando a spec manda (pela ordem delas). */
function mainDeferring(): {
  readonly calls: string[];
  readonly answer: (index: number, value: unknown) => void;
} {
  const calls: string[] = [];
  const replies: ((value: unknown) => void)[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (channel) => {
      calls.push(channel);
      return new Promise((resolve) => {
        replies.push(resolve);
      });
    },
    bus.subscribe,
  );
  return { calls, answer: (index, value) => replies[index]?.(value) };
}

const shop = '/home/ana/loja';
const API = { remote: 'git@github.com:ana/api.git', name: 'api', path: '/home/ana/api' };
const WEB = { remote: 'git@github.com:ana/web.git', name: 'web', path: null };
const offline = { code: 'server-offline', message: 'O servidor do Verbo não está respondendo.' };
/** O que a conexão recusada devolve a cada chamada: a recusa do servidor, com o código dela. */
const linkRefused = { code: 'protocol-mismatch', message: 'O servidor fala o protocolo 1-1.' };
/** O que a conexão devolve depois de desistir de esperar o servidor. */
const unreachable = {
  code: 'server-unreachable',
  message: 'O servidor do Verbo não está respondendo.',
};

describe('useFolders', () => {
  test('[PJFLDR-BUS-U01] lists the folders of the context, and here only the ones found on this machine; the personal folder has none and asks nothing', async () => {
    const calls = mainAnswering({ 'projects:folders': ok({ folders: [API, WEB], primary: null }) });
    const { result } = renderHook(() => useFolders(shop));
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    await waitFor(() =>
      expect(result.current.here).toStrictEqual([{ name: 'api', path: '/home/ana/api' }]),
    );
    expect(result.current.state).toStrictEqual({
      status: 'ready',
      folders: [API, WEB],
      primary: null,
    });
    const personal = renderHook(() => useFolders());
    expect(personal.result.current.state).toStrictEqual({
      status: 'ready',
      folders: [],
      primary: null,
    });
    expect(calls).toStrictEqual([{ channel: 'projects:folders', input: { path: shop } }]);
  });

  test('[PJFLDR-BUS-U02] attach asks for the folder and joins it; every reader of the context reads again; a cancelled dialog does nothing', async () => {
    const answers: Record<string, unknown> = {
      'projects:folders': ok({ folders: [], primary: null }),
      'window:folder': ok({ path: '/home/ana/api' }),
      'projects:attach': ok({ folders: [API] }),
    };
    const calls = mainAnswering(answers);
    const settings = renderHook(() => useFolders(shop));
    const sidebar = renderHook(() => useFolders(shop));
    await waitFor(() => expect(sidebar.result.current.state.status).toBe('ready'));
    answers['projects:folders'] = ok({ folders: [API], primary: null });
    let failure: unknown = 'nada';
    await act(async () => {
      failure = await settings.result.current.attach('Adicionar pasta');
    });
    expect(failure).toBe(undefined);
    await waitFor(() =>
      expect(sidebar.result.current.here).toStrictEqual([{ name: 'api', path: '/home/ana/api' }]),
    );
    expect(calls.slice(1, 3)).toStrictEqual([
      { channel: 'window:folder', input: { title: 'Adicionar pasta' } },
      { channel: 'projects:attach', input: { path: shop, folder: '/home/ana/api' } },
    ]);
    answers['window:folder'] = ok({ path: null });
    const before = calls.length;
    await act(async () => {
      failure = await settings.result.current.attach('Adicionar pasta');
    });
    expect(calls.slice(before).map((call) => call.channel)).toStrictEqual(['window:folder']);
  });

  test('[PJFLDR-BUS-U03] a refused join or removal hands back the error; folders that do not come are the failed state', async () => {
    const refused = { code: 'no-origin', message: 'O repositório não tem origin.' };
    mainAnswering({
      'projects:folders': fail(refused),
      'window:folder': ok({ path: '/home/ana/solto' }),
      'projects:attach': fail(refused),
      'projects:detach': fail(refused),
    });
    const { result } = renderHook(() => useFolders(shop));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: refused }),
    );
    expect(result.current.here).toStrictEqual([]);
    expect(await result.current.attach('Adicionar pasta')).toStrictEqual(refused);
    expect(await result.current.detach(API.remote)).toStrictEqual(refused);
  });

  test('[PJFLDR-BUS-U04] promoting a folder makes it the primary and tells that the context moved to it; a folder of another context opens its primary and moves there', async () => {
    const LOJA = { remote: 'git@github.com:ana/loja.git', name: 'loja', path: shop };
    const calls = mainAnswering({
      'projects:folders': ok({ folders: [API], primary: null }),
      'projects:promote': ok({ path: API.path }),
    });
    const moves: Moved[] = [];
    const listening = renderHook(() => useMoved((moved) => void moves.push(moved)));
    const primary = renderHook(() => useFolders(shop));
    await waitFor(() => expect(primary.result.current.state.status).toBe('ready'));
    expect(await primary.result.current.promote(API.path)).toBe(undefined);
    expect(calls[1]).toStrictEqual({
      channel: 'projects:promote',
      input: { path: shop, folder: API.path },
    });
    mainAnswering({
      'projects:folders': ok({ folders: [], primary: LOJA }),
      'projects:add': ok({ path: shop, name: 'Loja', person: null }),
    });
    const member = renderHook(() => useFolders(API.path));
    await waitFor(() => expect(member.result.current.state.status).toBe('ready'));
    expect(await member.result.current.openPrimary()).toBe(undefined);
    listening.unmount();
    expect(moves).toStrictEqual([
      { from: shop, to: API.path },
      { from: API.path, to: shop },
    ]);
  });

  test('[PJFLDR-BUS-U05] without the server the folders stay loading, and the connection coming back reads them again', async () => {
    const main = mainDeferring();
    const { result } = renderHook(() => useFolders(shop));
    await waitFor(() => expect(main.calls).toStrictEqual(['projects:folders']));
    act(() => main.answer(0, fail(offline)));
    act(() => bus.emit(hostEvents.restored.channel, {}));
    await waitFor(() => expect(main.calls).toStrictEqual(['projects:folders', 'projects:folders']));
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    expect(result.current.here).toStrictEqual([]);
    act(() => main.answer(1, ok({ folders: [API, WEB], primary: null })));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        folders: [API, WEB],
        primary: null,
      }),
    );
    expect(result.current.here).toStrictEqual([{ name: 'api', path: '/home/ana/api' }]);
  });

  test('[PJFLDR-BUS-U06] a read failing without the server after the connection came back ends with the read after it', async () => {
    const main = mainDeferring();
    const { result } = renderHook(() => useFolders(shop));
    await waitFor(() => expect(main.calls).toStrictEqual(['projects:folders']));
    act(() => bus.emit(hostEvents.restored.channel, {}));
    act(() => main.answer(0, fail(offline)));
    await waitFor(() => expect(main.calls).toStrictEqual(['projects:folders', 'projects:folders']));
    act(() => main.answer(1, ok({ folders: [API], primary: null })));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        folders: [API],
        primary: null,
      }),
    );
  });

  test('[PJFLDR-BUS-U07] once read, losing the server keeps the folders, and another failure is the failed state', async () => {
    const main = mainDeferring();
    const { result } = renderHook(() => useFolders(shop));
    await waitFor(() => expect(main.calls).toStrictEqual(['projects:folders']));
    act(() => main.answer(0, ok({ folders: [API, WEB], primary: null })));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    act(() => bus.emit(hostEvents.restored.channel, {}));
    await waitFor(() => expect(main.calls).toStrictEqual(['projects:folders', 'projects:folders']));
    act(() => main.answer(1, fail(offline)));
    act(() => bus.emit(hostEvents.restored.channel, {}));
    await waitFor(() =>
      expect(main.calls).toStrictEqual([
        'projects:folders',
        'projects:folders',
        'projects:folders',
      ]),
    );
    expect(result.current.state).toStrictEqual({
      status: 'ready',
      folders: [API, WEB],
      primary: null,
    });
    expect(result.current.here).toStrictEqual([{ name: 'api', path: '/home/ana/api' }]);
    act(() => main.answer(2, fail(linkRefused)));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: linkRefused }),
    );
    expect(main.calls).toStrictEqual(['projects:folders', 'projects:folders', 'projects:folders']);
  });

  test('[PJFLDR-BUS-U08] a server that does not come back: the connection giving up reads the list again and shows its error, not loading', async () => {
    const answers: Record<string, unknown> = { 'projects:folders': fail(offline) };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useFolders(shop));
    await waitFor(() =>
      expect(calls.map((call) => call.channel)).toStrictEqual(['projects:folders']),
    );
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    answers['projects:folders'] = fail(unreachable);
    act(() => bus.emit(hostEvents.unreachable.channel, {}));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: unreachable }),
    );
    expect(calls.map((call) => call.channel)).toStrictEqual([
      'projects:folders',
      'projects:folders',
    ]);
  });

  test('[PJFLDR-BUS-U09] with a remote machine in focus, attach asks the folder in the picker of the app, never in the system dialog, and joins the one chosen there', async () => {
    const calls = mainAnswering({
      'projects:folders': ok({ folders: [], primary: null }),
      'window:folder': ok({ path: '/home/ana/api' }),
      'projects:attach': ok({ folders: [API] }),
    });
    const asked: string[] = [];
    const { result } = renderHook(() => useFolders(shop), { wrapper: remote('/srv/api', asked) });
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    expect(await act(() => result.current.attach('Adicionar pasta'))).toBe(undefined);
    expect(asked).toStrictEqual(['Adicionar pasta']);
    expect(calls.filter((call) => call.channel !== 'projects:folders')).toStrictEqual([
      { channel: 'projects:attach', input: { path: shop, folder: '/srv/api' } },
    ]);
  });

  test('[PJFLDR-BUS-U10] after the promotion, the state of the triggers on this machine is forgotten for the old folder and for the new root', async () => {
    const calls = mainAnswering({
      'projects:folders': ok({ folders: [API], primary: null }),
      'projects:promote': ok({ path: API.path }),
      'triggers:forget': ok({ project: shop, forgotten: 1 }),
    });
    const { result } = renderHook(() => useFolders(shop));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    expect(await result.current.promote(API.path)).toBe(undefined);
    expect(calls.filter((call) => call.channel !== 'projects:folders')).toStrictEqual([
      { channel: 'projects:promote', input: { path: shop, folder: API.path } },
      { channel: 'triggers:forget', input: { project: shop } },
      { channel: 'triggers:forget', input: { project: API.path } },
    ]);
  });

  test('[PJFLDR-BUS-U11] a promotion refused forgets nothing and hands back the error', async () => {
    const refused = { code: 'not-a-clone', message: 'A pasta não é um clone do contexto.' };
    const calls = mainAnswering({
      'projects:folders': ok({ folders: [API], primary: null }),
      'projects:promote': fail(refused),
    });
    const { result } = renderHook(() => useFolders(shop));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    expect(await result.current.promote(API.path)).toStrictEqual(refused);
    expect(calls.filter((call) => call.channel !== 'projects:folders')).toStrictEqual([
      { channel: 'projects:promote', input: { path: shop, folder: API.path } },
    ]);
  });

  test('[PJFLDR-BUS-U12] forgetting that fails does not undo the promotion: it succeeds and the context moves', async () => {
    const calls = mainAnswering({
      'projects:folders': ok({ folders: [API], primary: null }),
      'projects:promote': ok({ path: API.path }),
      'triggers:forget': fail(offline),
    });
    const moves: Moved[] = [];
    const listening = renderHook(() => useMoved((moved) => void moves.push(moved)));
    const { result } = renderHook(() => useFolders(shop));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    expect(await result.current.promote(API.path)).toBe(undefined);
    listening.unmount();
    expect(moves).toStrictEqual([{ from: shop, to: API.path }]);
    expect(calls.filter((call) => call.channel === 'triggers:forget').length).toBe(2);
  });
});
