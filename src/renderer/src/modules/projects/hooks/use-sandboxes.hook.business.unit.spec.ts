import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
import { useSandboxes } from './use-sandboxes.hook';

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
    mainAnswering({ 'sandboxes:list': ok({ sandboxes: [login, draft] }) });
    const { result, unmount } = renderHook(() => useSandboxes(60_000));
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    expect(result.current.of('/home/ana/loja')).toStrictEqual([]);
    expect(result.current.find('login')).toBe(undefined);
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', sandboxes: [login, draft] }),
    );
    expect(result.current.of('/home/ana/loja')).toStrictEqual([login]);
    expect(result.current.of('/home/ana/outro')).toStrictEqual([]);
    expect(result.current.find('rascunho')).toStrictEqual(draft);
    expect(result.current.find('nada')).toBe(undefined);
    unmount();
  });

  test('[USESAN-BUS-U02] a list that does not come is the failed state, with no sandboxes', async () => {
    mainAnswering({ 'sandboxes:list': fail(broken) });
    const { result, unmount } = renderHook(() => useSandboxes(60_000));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: broken }),
    );
    expect(result.current.of('/home/ana/loja')).toStrictEqual([]);
    unmount();
  });

  test('[USESAN-BUS-U03] reads the list again and again, keeping the same state while nothing changes', async () => {
    const answers: Record<string, unknown> = { 'sandboxes:list': ok({ sandboxes: [login] }) };
    const calls = mainAnswering(answers);
    const { result, unmount } = renderHook(() => useSandboxes(5));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', sandboxes: [login] }),
    );
    const first = result.current.state;
    await waitFor(() => expect(calls.length > 3).toBe(true));
    expect(result.current.state).toBe(first);
    answers['sandboxes:list'] = ok({ sandboxes: [{ ...login, status: 'stopped', url: null }] });
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        sandboxes: [{ ...login, status: 'stopped', url: null }],
      }),
    );
    unmount();
    expect(calls.every((call) => call.channel === 'sandboxes:list')).toBe(true);
  });

  test('[USESAN-BUS-U04] create asks for the sandbox and lists again, handing back the sandbox or the error', async () => {
    const refused = { code: 'branch-exists', message: 'A branch sandbox/login já existe.' };
    const creation = {
      project: login.project,
      name: 'Login',
      from: 'main',
      branch: 'sandbox/login',
    };
    const answers: Record<string, unknown> = {
      'sandboxes:list': ok({ sandboxes: [] }),
      'sandboxes:create': ok(login),
    };
    const calls = mainAnswering(answers);
    const { result, unmount } = renderHook(() => useSandboxes(60_000));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    answers['sandboxes:list'] = ok({ sandboxes: [login] });
    expect(await act(() => result.current.create(creation))).toStrictEqual({ sandbox: login });
    expect(result.current.find('login')).toStrictEqual(login);
    answers['sandboxes:create'] = fail(refused);
    expect(await act(() => result.current.create({ ...creation, branch: null }))).toStrictEqual({
      error: refused,
    });
    unmount();
    expect(calls).toStrictEqual([
      { channel: 'sandboxes:list', input: {} },
      { channel: 'sandboxes:create', input: creation },
      { channel: 'sandboxes:list', input: {} },
      { channel: 'sandboxes:create', input: { ...creation, branch: null } },
      { channel: 'sandboxes:list', input: {} },
    ]);
  });

  test('[USESAN-BUS-U05] start, stop and remove ask for it and list again, handing back the error when it did not go', async () => {
    const refused = { code: 'no-recipe', message: 'O projeto não tem receita.' };
    const answers: Record<string, unknown> = {
      'sandboxes:list': ok({ sandboxes: [draft] }),
      'sandboxes:start': fail(refused),
      'sandboxes:stop': ok(draft),
      'sandboxes:remove': ok({ id: draft.id }),
    };
    const calls = mainAnswering(answers);
    const { result, unmount } = renderHook(() => useSandboxes(60_000));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    expect(await act(() => result.current.start('rascunho'))).toStrictEqual(refused);
    expect(await act(() => result.current.stop('rascunho'))).toBe(undefined);
    answers['sandboxes:list'] = ok({ sandboxes: [] });
    expect(await act(() => result.current.remove('rascunho'))).toBe(undefined);
    expect(result.current.state).toStrictEqual({ status: 'ready', sandboxes: [] });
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
});
