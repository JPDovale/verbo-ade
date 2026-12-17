import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { hostEvents } from '../../../../../shared/contracts/host.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useLibrary } from './use-library.hook';

afterEach(cleanup);

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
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

const vega: Agent = {
  slug: 'vega',
  name: 'Revisora',
  description: '',
  codename: 'Vega',
  avatar: { icon: 'hexagon', color: 'cyan' },
  runtime: {
    provider: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'high',
    permissionMode: 'default',
    allowedTools: [],
    disallowedTools: [],
  },
  systemPrompt: 'Revisa PRs.',
};
const refused = { code: 'invalid-slug', message: 'Use kebab-case.' };
const offline = { code: 'server-offline', message: 'O servidor do Verbo não está respondendo.' };
/** O que a conexão recusada devolve a cada chamada: a recusa do servidor, com o código dela. */
const linkRefused = { code: 'protocol-mismatch', message: 'O servidor fala o protocolo 1-1.' };
/** O que a conexão devolve depois de desistir de esperar o servidor. */
const unreachable = {
  code: 'server-unreachable',
  message: 'O servidor do Verbo não está respondendo.',
};
const list = { channel: 'agents:list', input: {} } as const;

describe('useLibrary', () => {
  test('[USELIB-BUS-U01] starts loading, then lists the agents once', async () => {
    const calls = mainAnswering({
      'agents:list': ok({ agents: [vega], invalid: [], revisions: {} }),
    });
    const { result } = renderHook(() => useLibrary());
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        agents: [vega],
        revisions: {},
      }),
    );
    expect(calls).toStrictEqual([list]);
  });

  test('[USELIB-BUS-U02] a failed list becomes the failed state, with the error', async () => {
    mainAnswering({ 'agents:list': fail(refused) });
    const { result } = renderHook(() => useLibrary());
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: refused }),
    );
  });

  test('[USELIB-BUS-U03] create saves the agent and lists the agents again', async () => {
    const answers: Record<string, unknown> = {
      'agents:list': ok({ agents: [], invalid: [], revisions: {} }),
      'agents:save': ok(vega),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(calls).toHaveLength(1));
    answers['agents:list'] = ok({ agents: [vega], invalid: [], revisions: {} });
    const failure = await act(() => result.current.create(vega));
    expect(failure).toBe(undefined);
    expect(result.current.state).toStrictEqual({ status: 'ready', agents: [vega], revisions: {} });
    expect(calls).toStrictEqual([list, { channel: 'agents:save', input: vega }, list]);
  });

  test('[USELIB-BUS-U04] a refused create hands back the error and does not list again', async () => {
    const calls = mainAnswering({
      'agents:list': ok({ agents: [], invalid: [], revisions: {} }),
      'agents:save': fail(refused),
    });
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(calls).toHaveLength(1));
    const failure = await act(() => result.current.create(vega));
    expect(failure).toStrictEqual(refused);
    expect(calls).toStrictEqual([list, { channel: 'agents:save', input: vega }]);
  });

  test('[USELIB-BUS-U05] with a project, lists and saves the agents of its .verbo', async () => {
    const answers: Record<string, unknown> = {
      'agents:list': ok({ agents: [vega], invalid: [], revisions: {} }),
      'agents:save': ok(vega),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useLibrary('/home/ana/loja'));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    await act(() => result.current.create(vega));
    expect(calls.map((call) => call.input)).toStrictEqual([
      { project: '/home/ana/loja' },
      { ...vega, project: '/home/ana/loja' },
      { project: '/home/ana/loja' },
    ]);
  });

  test('[USELIB-BUS-U06] save writes an agent with the scripts of its evals and the revision of the list, and lists again; a refusal is the error', async () => {
    const answers: Record<string, unknown> = {
      'agents:list': ok({ agents: [vega], invalid: [], revisions: { vega: 'r1' } }),
      'agents:save': ok(vega),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useLibrary('/home/ana/loja'));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    expect(
      await act(() => result.current.save(vega, { 'lint.sh': 'pnpm lint\n' })),
    ).toBeUndefined();
    answers['agents:save'] = fail(refused);
    expect(await act(() => result.current.save(vega, {}))).toStrictEqual(refused);
    expect(calls.map((call) => call.input)).toStrictEqual([
      { project: '/home/ana/loja' },
      { ...vega, project: '/home/ana/loja', scripts: { 'lint.sh': 'pnpm lint\n' }, revision: 'r1' },
      { project: '/home/ana/loja' },
      { ...vega, project: '/home/ana/loja', scripts: {}, revision: 'r1' },
    ]);
  });

  test('[USELIB-BUS-U07] whoever shows the agents at the same time shares one read', async () => {
    const calls = mainAnswering({
      'agents:list': ok({ agents: [vega], invalid: [], revisions: {} }),
    });
    const { result } = renderHook(() => [useLibrary().state, useLibrary().state]);
    const ready = { status: 'ready', agents: [vega], revisions: {} };
    await waitFor(() => expect(result.current).toStrictEqual([ready, ready]));
    expect(calls).toStrictEqual([list]);
  });

  test('[USELIB-BUS-U08] a change the revision announces after mounting lists again; the count it mounts with does not', async () => {
    const calls = mainAnswering({
      'agents:list': ok({ agents: [vega], invalid: [], revisions: {} }),
    });
    const { rerender } = renderHook(
      ({ count }) => useLibrary(undefined, { count, changed: () => {} }),
      {
        initialProps: { count: 3 },
      },
    );
    await waitFor(() => expect(calls).toStrictEqual([list]));
    rerender({ count: 4 });
    await waitFor(() => expect(calls).toStrictEqual([list, list]));
  });

  test('[USELIB-BUS-U09] switching to another project shows loading until its list arrives, not the list of the previous one', async () => {
    const calls = mainAnswering({
      'agents:list': ok({ agents: [vega], invalid: [], revisions: {} }),
    });
    const { result, rerender } = renderHook(({ project }) => useLibrary(project), {
      initialProps: { project: '/home/ana/loja' },
    });
    const ready = { status: 'ready', agents: [vega], revisions: {} };
    await waitFor(() => expect(result.current.state).toStrictEqual(ready));
    rerender({ project: '/home/ana/blog' });
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    await waitFor(() => expect(result.current.state).toStrictEqual(ready));
    expect(calls.map((call) => call.input)).toStrictEqual([
      { project: '/home/ana/loja' },
      { project: '/home/ana/blog' },
    ]);
  });

  test('[USELIB-BUS-U10] without the server the list stays loading, and the connection coming back reads it again', async () => {
    const main = mainDeferring();
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(main.calls).toStrictEqual(['agents:list']));
    act(() => main.answer(0, fail(offline)));
    act(() => bus.emit(hostEvents.restored.channel, {}));
    await waitFor(() => expect(main.calls).toStrictEqual(['agents:list', 'agents:list']));
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    act(() => main.answer(1, ok({ agents: [vega], invalid: [], revisions: {} })));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        agents: [vega],
        revisions: {},
      }),
    );
  });

  test('[USELIB-BUS-U11] a read failing without the server after the connection came back ends with the read after it', async () => {
    const main = mainDeferring();
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(main.calls).toStrictEqual(['agents:list']));
    act(() => bus.emit(hostEvents.restored.channel, {}));
    act(() => main.answer(0, fail(offline)));
    await waitFor(() => expect(main.calls).toStrictEqual(['agents:list', 'agents:list']));
    act(() => main.answer(1, ok({ agents: [vega], invalid: [], revisions: {} })));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        agents: [vega],
        revisions: {},
      }),
    );
  });

  test('[USELIB-BUS-U12] once listed, losing the server keeps the list, and another failure is the failed state', async () => {
    const answers: Record<string, unknown> = {
      'agents:list': ok({ agents: [vega], invalid: [], revisions: {} }),
      'agents:save': ok(vega),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useLibrary());
    const ready = { status: 'ready', agents: [vega], revisions: {} };
    await waitFor(() => expect(result.current.state).toStrictEqual(ready));
    answers['agents:list'] = fail(offline);
    expect(await act(() => result.current.create(vega))).toBe(undefined);
    expect(result.current.state).toStrictEqual(ready);
    answers['agents:list'] = fail(linkRefused);
    act(() => bus.emit(hostEvents.restored.channel, {}));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: linkRefused }),
    );
    expect(calls).toStrictEqual([list, { channel: 'agents:save', input: vega }, list, list]);
  });

  test('[USELIB-BUS-U13] a server that does not come back: the connection giving up reads the list again and shows its error, not loading', async () => {
    const answers: Record<string, unknown> = { 'agents:list': fail(offline) };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(calls).toStrictEqual([list]));
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    answers['agents:list'] = fail(unreachable);
    act(() => bus.emit(hostEvents.unreachable.channel, {}));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: unreachable }),
    );
    expect(calls).toStrictEqual([list, list]);
  });
});
