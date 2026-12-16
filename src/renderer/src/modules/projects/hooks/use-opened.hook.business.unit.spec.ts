import { createElement, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Project } from '../../../../../shared/schemas/project.schema';
import { useOpened } from './use-opened.hook';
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

const shop: Project = { path: '/home/ana/loja', name: 'Loja', person: 'ana' };
const refused = { code: 'not-a-repository', message: '/tmp não está num repositório git.' };

describe('useOpened', () => {
  test('[PJOPNK-BUS-U01] starts loading, then lists the open projects and the paths of those that did not describe; a failure is the failed state', async () => {
    mainAnswering({
      'projects:list': ok({
        projects: [shop],
        invalid: [{ scope: 'project', path: '/home/ana/sumiu', message: 'Não é um repositório.' }],
      }),
    });
    const { result } = renderHook(() => useOpened());
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        projects: [shop],
        invalid: ['/home/ana/sumiu'],
      }),
    );
    mainAnswering({ 'projects:list': fail(refused) });
    const failed = renderHook(() => useOpened());
    await waitFor(() =>
      expect(failed.result.current.state).toStrictEqual({ status: 'failed', error: refused }),
    );
  });

  test('[PJOPNK-BUS-U02] open asks the folder in the system dialog, opens it and lists again; a refusal hands back the error', async () => {
    const answers: Record<string, unknown> = {
      'projects:list': ok({ projects: [], invalid: [] }),
      'window:folder': ok({ path: '/home/ana/loja/src' }),
      'projects:add': ok(shop),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useOpened());
    await waitFor(() => expect(calls).toHaveLength(1));
    answers['projects:list'] = ok({ projects: [shop], invalid: [] });
    expect(await act(() => result.current.open('Abrir projeto'))).toStrictEqual({ project: shop });
    expect(result.current.state).toStrictEqual({ status: 'ready', projects: [shop], invalid: [] });
    answers['window:folder'] = ok({ path: '/tmp' });
    answers['projects:add'] = fail(refused);
    expect(await act(() => result.current.open('Abrir projeto'))).toStrictEqual({ error: refused });
    expect(calls).toStrictEqual([
      { channel: 'projects:list', input: {} },
      { channel: 'window:folder', input: { title: 'Abrir projeto' } },
      { channel: 'projects:add', input: { path: '/home/ana/loja/src' } },
      { channel: 'projects:list', input: {} },
      { channel: 'window:folder', input: { title: 'Abrir projeto' } },
      { channel: 'projects:add', input: { path: '/tmp' } },
    ]);
  });

  test('[PJOPNK-BUS-U04] canceling the dialog opens nothing, and a dialog that fails hands back the error', async () => {
    const broken = { code: 'dialog-failed', message: 'sem portal' };
    const answers: Record<string, unknown> = {
      'projects:list': ok({ projects: [], invalid: [] }),
      'window:folder': ok({ path: null }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useOpened());
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(await act(() => result.current.open('Abrir projeto'))).toStrictEqual({});
    answers['window:folder'] = fail(broken);
    expect(await act(() => result.current.open('Abrir projeto'))).toStrictEqual({ error: broken });
    expect(calls.map((call) => call.channel)).toStrictEqual([
      'projects:list',
      'window:folder',
      'window:folder',
    ]);
  });

  test('[PJOPNK-BUS-U03] remove closes the project and lists again', async () => {
    const answers: Record<string, unknown> = {
      'projects:list': ok({ projects: [shop], invalid: [] }),
      'projects:remove': ok({ path: shop.path }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useOpened());
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    answers['projects:list'] = ok({ projects: [], invalid: [] });
    await act(() => result.current.remove(shop.path));
    expect(result.current.state).toStrictEqual({ status: 'ready', projects: [], invalid: [] });
    expect(calls.map((call) => call.channel)).toStrictEqual([
      'projects:list',
      'projects:remove',
      'projects:list',
    ]);
  });

  test('[PJOPNK-BUS-U05] with a remote machine in focus, open asks the folder in the picker of the app, never in the system dialog, and opens the one chosen there; giving up opens nothing', async () => {
    const answers: Record<string, unknown> = {
      'projects:list': ok({ projects: [], invalid: [] }),
      'window:folder': ok({ path: '/home/ana/loja' }),
      'projects:add': ok({ ...shop, path: '/srv/loja' }),
    };
    const calls = mainAnswering(answers);
    const asked: string[] = [];
    const chosen = renderHook(() => useOpened(), { wrapper: remote('/srv/loja/src', asked) });
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(await act(() => chosen.result.current.open('Novo contexto'))).toStrictEqual({
      project: { ...shop, path: '/srv/loja' },
    });
    const given = renderHook(() => useOpened(), { wrapper: remote(null, asked) });
    await waitFor(() => expect(given.result.current.state.status).toBe('ready'));
    expect(await act(() => given.result.current.open('Novo contexto'))).toStrictEqual({});
    expect(asked).toStrictEqual(['Novo contexto', 'Novo contexto']);
    expect(calls).toStrictEqual([
      { channel: 'projects:list', input: {} },
      { channel: 'projects:add', input: { path: '/srv/loja/src' } },
      { channel: 'projects:list', input: {} },
      { channel: 'projects:list', input: {} },
    ]);
  });
});
