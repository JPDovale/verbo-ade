import { createElement, type ReactNode } from 'react';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { hostEvents } from '../../../../../shared/contracts/host.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Project } from '../../../../../shared/schemas/project.schema';
import { useOpened } from './use-opened.hook';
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

const shop: Project = { path: '/home/ana/loja', name: 'Loja', person: 'ana' };
const refused = { code: 'not-a-repository', message: '/tmp não está num repositório git.' };
const offline = { code: 'server-offline', message: 'O servidor do Verbo não está respondendo.' };
/** O que a conexão recusada devolve a cada chamada: a recusa do servidor, com o código dela. */
const linkRefused = { code: 'protocol-mismatch', message: 'O servidor fala o protocolo 1-1.' };
/** O que a conexão devolve depois de desistir de esperar o servidor. */
const unreachable = {
  code: 'server-unreachable',
  message: 'O servidor do Verbo não está respondendo.',
};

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

  test('[PJOPNK-BUS-U05] without the server the list stays loading, and the connection coming back reads it again', async () => {
    const main = mainDeferring();
    const { result } = renderHook(() => useOpened());
    await waitFor(() => expect(main.calls).toStrictEqual(['projects:list']));
    act(() => main.answer(0, fail(offline)));
    act(() => bus.emit(hostEvents.restored.channel, {}));
    await waitFor(() => expect(main.calls).toStrictEqual(['projects:list', 'projects:list']));
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    act(() => main.answer(1, ok({ projects: [shop], invalid: [] })));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        projects: [shop],
        invalid: [],
      }),
    );
  });

  test('[PJOPNK-BUS-U06] a read failing without the server after the connection came back ends with the read after it', async () => {
    const main = mainDeferring();
    const { result } = renderHook(() => useOpened());
    await waitFor(() => expect(main.calls).toStrictEqual(['projects:list']));
    act(() => bus.emit(hostEvents.restored.channel, {}));
    act(() => main.answer(0, fail(offline)));
    await waitFor(() => expect(main.calls).toStrictEqual(['projects:list', 'projects:list']));
    act(() => main.answer(1, ok({ projects: [shop], invalid: [] })));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        projects: [shop],
        invalid: [],
      }),
    );
  });

  test('[PJOPNK-BUS-U07] once listed, losing the server keeps the list, and another failure is the failed state', async () => {
    const answers: Record<string, unknown> = {
      'projects:list': ok({ projects: [shop], invalid: [] }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useOpened());
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    answers['projects:list'] = fail(offline);
    await act(() => result.current.remove(shop.path));
    expect(result.current.state).toStrictEqual({ status: 'ready', projects: [shop], invalid: [] });
    answers['projects:list'] = fail(linkRefused);
    act(() => bus.emit(hostEvents.restored.channel, {}));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: linkRefused }),
    );
    expect(calls.map((call) => call.channel)).toStrictEqual([
      'projects:list',
      'projects:remove',
      'projects:list',
      'projects:list',
    ]);
  });

  test('[PJOPNK-BUS-U08] a server that does not come back: the connection giving up reads the list again and shows its error, not loading', async () => {
    const answers: Record<string, unknown> = { 'projects:list': fail(offline) };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useOpened());
    await waitFor(() => expect(calls.map((call) => call.channel)).toStrictEqual(['projects:list']));
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    answers['projects:list'] = fail(unreachable);
    act(() => bus.emit(hostEvents.unreachable.channel, {}));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: unreachable }),
    );
    expect(calls.map((call) => call.channel)).toStrictEqual(['projects:list', 'projects:list']);
  });

  test('[PJOPNK-BUS-U09] with a remote machine in focus, open asks the folder in the picker of the app, never in the system dialog, and opens the one chosen there; giving up opens nothing', async () => {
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
    // O segundo mostra a lista que o primeiro já leu (o store é dividido): nada é lido de novo.
    expect(calls).toStrictEqual([
      { channel: 'projects:list', input: {} },
      { channel: 'projects:add', input: { path: '/srv/loja/src' } },
      { channel: 'projects:list', input: {} },
    ]);
  });
});
