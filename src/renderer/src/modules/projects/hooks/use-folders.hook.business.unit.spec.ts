import { createElement, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useFolders } from './use-folders.hook';
import { type Moved, useMoved } from './use-moved.hook';
import { usePicker } from './use-picker.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o servidor respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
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

const shop = '/home/ana/loja';
const API = { remote: 'git@github.com:ana/api.git', name: 'api', path: '/home/ana/api' };
const WEB = { remote: 'git@github.com:ana/web.git', name: 'web', path: null };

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
    expect(calls.slice(2, 4)).toStrictEqual([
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

  test('[PJFLDR-BUS-U05] with a remote machine in focus, attach asks the folder in the picker of the app, never in the system dialog, and joins the one chosen there', async () => {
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
});
