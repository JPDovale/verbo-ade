import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Sandbox, TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { useDock } from './use-dock.hook';

const login: Sandbox = {
  id: 'login',
  kind: 'task',
  project: '/loja',
  name: 'Login',
  path: '/copias/login',
  from: 'main',
  branch: 'verbo/login',
  ports: { PORT: 20001 },
  status: 'stopped',
  url: null,
  error: null,
};
/** Uma cópia de tarefa que nunca subiu: parada e sem portas. */
const idle: Sandbox = { ...login, id: 'idle', path: '/copias/idle', ports: {} };

const run: TestRun = {
  id: 'r1',
  project: '/loja',
  source: '/loja',
  branch: 'main',
  commit: 'abc',
  base: null,
  suites: ['unit'],
  requester: 'chat',
  status: 'passed',
  slot: 1,
  ahead: 0,
  created: '2026-11-28T10:00:00.000Z',
  started: null,
  finished: null,
  results: [],
  error: null,
};

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

function mainAnswering(sandboxes: readonly Sandbox[], runs: readonly TestRun[]): Call[] {
  const calls: Call[] = [];
  const answers: Record<string, unknown> = {
    'sandboxes:list': ok({ sandboxes }),
    'sandboxes:start': ok(login),
    'sandboxes:stop': ok(login),
    'tests:list': ok({ parallel: 1, suites: [], runs, total: runs.length }),
    'tests:cancel': ok(run),
    'browser:open': ok({ tabs: [], active: null, driven: 0 }),
  };
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const source = {
  chat: 'chat',
  project: '/loja',
  folders: ['/loja', '/copias/login', '/copias/idle'],
  chats: ['chat'],
  branches: ['verbo/login'],
};

describe('useDock', () => {
  test('[USEDO-BUS-U01] has the sandboxes of the folders of the conversation that ran at least once', async () => {
    localStorage.clear();
    mainAnswering([login, idle, { ...login, id: 'other', path: '/copias/other' }], []);
    const { result, unmount } = renderHook(() => useDock(source));
    await waitFor(() => expect(result.current.sandboxes).toStrictEqual([login]));
    unmount();
  });

  test('[USEDO-BUS-U02] asks for every run of its chats and of its copies, and shows the live ones first', async () => {
    const copy: TestRun = { ...run, id: 'copy', status: 'running' };
    const calls = mainAnswering([], [{ ...run, id: 'a' }, { ...run, id: 'b' }, copy]);
    const { result, unmount } = renderHook(() => useDock(source));
    await waitFor(() =>
      expect(result.current.runs.map((one) => one.id)).toStrictEqual(['copy', 'a', 'b']),
    );
    expect(calls.findLast((call) => call.channel === 'tests:list')?.input).toStrictEqual({
      project: '/loja',
      limit: 10_000,
      chats: ['chat'],
      sources: ['/copias/login', '/copias/idle'],
      branches: ['verbo/login'],
    });
    unmount();
  });

  test('[USEDO-BUS-U03] in the folder of a sandbox, reads the queue of its project', async () => {
    const calls = mainAnswering([login], []);
    const { result, unmount } = renderHook(() =>
      useDock({
        chat: 'chat',
        project: '/copias/login',
        folders: ['/copias/login'],
        chats: [],
        branches: [],
      }),
    );
    await waitFor(() => expect(result.current.sandboxes).toStrictEqual([login]));
    await waitFor(() =>
      expect(calls.findLast((call) => call.channel === 'tests:list')?.input).toStrictEqual({
        project: '/loja',
        limit: 10_000,
        chats: [],
        sources: ['/copias/login'],
        branches: ['verbo/login'],
      }),
    );
    unmount();
  });

  test('[USEDO-BUS-U04] starts, stops and cancels, and remembers that it was folded', async () => {
    localStorage.clear();
    const calls = mainAnswering([login], []);
    const first = renderHook(() => useDock(source));
    expect(first.result.current.open).toBe(true);
    act(() => first.result.current.toggle());
    expect(first.result.current.open).toBe(false);
    act(() => {
      first.result.current.start('login');
      first.result.current.stop('login');
      first.result.current.cancel('r1');
    });
    await waitFor(() =>
      expect(calls.filter((call) => !call.channel.endsWith(':list'))).toStrictEqual([
        { channel: 'sandboxes:start', input: { id: 'login' } },
        { channel: 'sandboxes:stop', input: { id: 'login' } },
        { channel: 'tests:cancel', input: { id: 'r1' } },
      ]),
    );
    first.unmount();
    const again = renderHook(() => useDock(source));
    expect(again.result.current.open).toBe(false);
    act(() => again.result.current.toggle());
    expect(again.result.current.open).toBe(true);
    again.unmount();
  });

  test('[USEDO-BUS-U05] visiting a port opens it in the app browser and asks to show it', () => {
    const calls = mainAnswering([], []);
    const shown: string[] = [];
    const { result, unmount } = renderHook(() =>
      useDock({ ...source, onBrowse: () => shown.push('browser') }),
    );
    act(() => result.current.visit(20001));
    expect(shown).toStrictEqual(['browser']);
    expect(calls.filter((call) => call.channel === 'browser:open')).toStrictEqual([
      { channel: 'browser:open', input: { url: 'http://localhost:20001' } },
    ]);
    unmount();
  });

  test('[USEDO-BUS-U06] a worktree of the conversation with no sandbox started in it comes apart', async () => {
    localStorage.clear();
    const bare: Sandbox = { ...login, id: 'bare', kind: 'worktree', ports: {}, status: 'stopped' };
    mainAnswering([bare, { ...bare, id: 'other', path: '/copias/other' }], []);
    const { result, unmount } = renderHook(() => useDock(source));
    await waitFor(() => expect(result.current.worktrees).toStrictEqual([bare]));
    expect(result.current.sandboxes).toStrictEqual([]);
    unmount();
  });

  test('[USEDO-BUS-U07] a worktree a chat of the conversation created, or started by a path, comes in without being its folder', async () => {
    localStorage.clear();
    const created: Sandbox = {
      ...login,
      id: 'filtro',
      kind: 'worktree',
      path: '/copias/filtro',
      ports: {},
      chat: 'chat',
    };
    const started: Sandbox = { ...login, id: 'datas', path: '/repos/datas', chat: 'chat' };
    mainAnswering([created, started, { ...created, id: 'alheia', chat: 'outro' }], []);
    const { result, unmount } = renderHook(() => useDock(source));
    await waitFor(() => expect(result.current.worktrees).toStrictEqual([created]));
    expect(result.current.sandboxes).toStrictEqual([started]);
    unmount();
  });
});
