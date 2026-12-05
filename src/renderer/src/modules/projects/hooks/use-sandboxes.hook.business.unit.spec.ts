import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { sandboxesEvents } from '../../../../../shared/contracts/sandboxes.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
import { useSandboxes } from './use-sandboxes.hook';

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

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

const login: Sandbox = {
  id: 'login',
  kind: 'sandbox',
  project: '/home/ana/loja',
  name: 'Login',
  path: '/home/ana/.verbo-ade/sandboxes/login',
  from: 'main',
  branch: 'sandbox/login',
  ports: { PORT: 4100 },
  status: 'running',
  url: 'http://localhost:4100',
  error: null,
};
const draft: Sandbox = {
  id: 'rascunho',
  kind: 'sandbox',
  project: '/home/ana/blog',
  name: 'Rascunho',
  path: '/home/ana/.verbo-ade/sandboxes/rascunho',
  from: 'dev',
  branch: null,
  ports: { PORT: 4200, API_PORT: 4201 },
  status: 'stopped',
  url: null,
  error: null,
};
const broken = { code: 'io-failed', message: 'sem sandboxes.yaml' };

describe('useSandboxes', () => {
  test('[USESAN-BUS-U01] starts loading, then lists the sandboxes; of picks those of a project and find the one of an id', async () => {
    mainAnswering({ 'sandboxes:list': ok({ sandboxes: [login, draft], limits: {} }) });
    const { result, unmount } = renderHook(() => useSandboxes());
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    expect(result.current.of('/home/ana/loja')).toStrictEqual([]);
    expect(result.current.find('login')).toBe(undefined);
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        sandboxes: [login, draft],
        limits: {},
      }),
    );
    expect(result.current.of('/home/ana/loja')).toStrictEqual([login]);
    expect(result.current.of('/home/ana/outro')).toStrictEqual([]);
    expect(result.current.find('rascunho')).toStrictEqual(draft);
    expect(result.current.find('nada')).toBe(undefined);
    unmount();
  });

  test('[USESAN-BUS-U02] a list that does not come is the failed state, with no sandboxes', async () => {
    mainAnswering({ 'sandboxes:list': fail(broken) });
    const { result, unmount } = renderHook(() => useSandboxes());
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: broken }),
    );
    expect(result.current.of('/home/ana/loja')).toStrictEqual([]);
    unmount();
  });

  test('[USESAN-BUS-U03] reads the list again when the server says a sandbox changed, keeping the same state while nothing changes', async () => {
    const answers: Record<string, unknown> = {
      'sandboxes:list': ok({ sandboxes: [login], limits: {} }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useSandboxes());
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        sandboxes: [login],
        limits: {},
      }),
    );
    const first = result.current.state;
    act(() => bus.emit(sandboxesEvents.changed.channel, { id: 'login' }));
    await waitFor(() => expect(calls.length).toBe(2));
    expect(result.current.state).toBe(first);
    answers['sandboxes:list'] = ok({
      sandboxes: [{ ...login, status: 'stopped', url: null }],
      limits: {},
    });
    act(() => bus.emit(sandboxesEvents.changed.channel, { id: 'login' }));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        sandboxes: [{ ...login, status: 'stopped', url: null }],
        limits: {},
      }),
    );
    expect(calls).toStrictEqual([
      { channel: 'sandboxes:list', input: {} },
      { channel: 'sandboxes:list', input: {} },
      { channel: 'sandboxes:list', input: {} },
    ]);
  });

  test('[USESAN-BUS-U04] create asks for the sandbox of the folder and lists again, handing back the sandbox or the error', async () => {
    const refused = { code: 'not-a-repository', message: '/fora não está num repositório git.' };
    const answers: Record<string, unknown> = {
      'sandboxes:list': ok({ sandboxes: [], limits: {} }),
      'sandboxes:create': ok(login),
    };
    const calls = mainAnswering(answers);
    const { result, unmount } = renderHook(() => useSandboxes());
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    answers['sandboxes:list'] = ok({ sandboxes: [login], limits: {} });
    expect(await act(() => result.current.create(login.project))).toStrictEqual({ sandbox: login });
    expect(result.current.find('login')).toStrictEqual(login);
    answers['sandboxes:create'] = fail(refused);
    expect(await act(() => result.current.create('/fora'))).toStrictEqual({
      error: refused,
    });
    unmount();
    expect(calls).toStrictEqual([
      { channel: 'sandboxes:list', input: {} },
      { channel: 'sandboxes:create', input: { folder: login.project } },
      { channel: 'sandboxes:list', input: {} },
      { channel: 'sandboxes:create', input: { folder: '/fora' } },
      { channel: 'sandboxes:list', input: {} },
    ]);
  });

  test('[USESAN-BUS-U05] start, stop and remove ask for it and list again, handing back the error when it did not go', async () => {
    const refused = { code: 'no-recipe', message: 'O projeto não tem receita.' };
    const answers: Record<string, unknown> = {
      'sandboxes:list': ok({ sandboxes: [draft], limits: {} }),
      'sandboxes:start': fail(refused),
      'sandboxes:stop': ok(draft),
      'sandboxes:remove': ok({ id: draft.id }),
    };
    const calls = mainAnswering(answers);
    const { result, unmount } = renderHook(() => useSandboxes());
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    expect(await act(() => result.current.start('rascunho'))).toStrictEqual(refused);
    expect(await act(() => result.current.stop('rascunho'))).toBe(undefined);
    answers['sandboxes:list'] = ok({ sandboxes: [], limits: {} });
    expect(await act(() => result.current.remove('rascunho'))).toBe(undefined);
    expect(result.current.state).toStrictEqual({ status: 'ready', sandboxes: [], limits: {} });
    unmount();
    expect(calls).toStrictEqual([
      { channel: 'sandboxes:list', input: {} },
      { channel: 'sandboxes:start', input: { id: 'rascunho' } },
      { channel: 'sandboxes:list', input: {} },
      { channel: 'sandboxes:stop', input: { id: 'rascunho' } },
      { channel: 'sandboxes:list', input: {} },
      { channel: 'sandboxes:remove', input: { id: 'rascunho' } },
      { channel: 'sandboxes:list', input: {} },
    ]);
  });

  test('[USESAN-BUS-U06] limitOf reads the limit of a project from the list, and setLimit saves it and lists again', async () => {
    const answers: Record<string, unknown> = {
      'sandboxes:list': ok({ sandboxes: [login], limits: { [login.project]: 2 } }),
      'sandboxes:limit': ok({ project: login.project, limit: 3 }),
    };
    const calls = mainAnswering(answers);
    const { result, unmount } = renderHook(() => useSandboxes());
    await waitFor(() => expect(result.current.limitOf(login.project)).toBe(2));
    expect(result.current.limitOf('/repos/outro')).toBe(null);
    answers['sandboxes:list'] = ok({ sandboxes: [login], limits: { [login.project]: 3 } });
    expect(await act(() => result.current.setLimit(login.project, 3))).toBe(undefined);
    expect(result.current.limitOf(login.project)).toBe(3);
    unmount();
    expect(calls).toStrictEqual([
      { channel: 'sandboxes:list', input: {} },
      { channel: 'sandboxes:limit', input: { project: login.project, limit: 3 } },
      { channel: 'sandboxes:list', input: {} },
    ]);
  });

  test('[USESAN-BUS-U07] a port opens in the app browser, on localhost', async () => {
    const calls = mainAnswering({
      'sandboxes:list': ok({ sandboxes: [login], limits: {} }),
      'browser:open': ok({ opened: true }),
    });
    const { result, unmount } = renderHook(() => useSandboxes());
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    result.current.visit(4100);
    expect(calls).toStrictEqual([
      { channel: 'sandboxes:list', input: {} },
      { channel: 'browser:open', input: { url: 'http://localhost:4100' } },
    ]);
    unmount();
  });
});
