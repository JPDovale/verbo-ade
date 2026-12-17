import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { hostEvents } from '../../../../../shared/contracts/host.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Room } from '../../../../../shared/schemas/room.schema';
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

const review: Room = {
  slug: 'review',
  name: 'Revisão',
  description: '',
  lead: 'vega',
  members: ['vega'],
  links: [],
  brief: 'Revisar.',
};
const refused = { code: 'invalid-room', message: 'o agente vega não existe.' };
const offline = { code: 'server-offline', message: 'O servidor do Verbo não está respondendo.' };
/** O que a conexão recusada devolve a cada chamada: a recusa do servidor, com o código dela. */
const linkRefused = { code: 'protocol-mismatch', message: 'O servidor fala o protocolo 1-1.' };
/** O que a conexão devolve depois de desistir de esperar o servidor. */
const unreachable = {
  code: 'server-unreachable',
  message: 'O servidor do Verbo não está respondendo.',
};
const list = { channel: 'rooms:list', input: {} } as const;

describe('useLibrary (rooms)', () => {
  test('[RMLIBK-BUS-U01] starts loading, then lists the rooms', async () => {
    const calls = mainAnswering({
      'rooms:list': ok({ rooms: [review], invalid: [], revisions: {} }),
    });
    const { result } = renderHook(() => useLibrary());
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        rooms: [review],
        revisions: {},
      }),
    );
    expect(calls).toStrictEqual([list]);
  });

  test('[RMLIBK-BUS-U02] a failed list becomes the failed state', async () => {
    mainAnswering({ 'rooms:list': fail(refused) });
    const { result } = renderHook(() => useLibrary());
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: refused }),
    );
  });

  test('[RMLIBK-BUS-U03] create saves and lists again; a refusal hands back the error', async () => {
    const answers: Record<string, unknown> = {
      'rooms:list': ok({ rooms: [], invalid: [], revisions: {} }),
      'rooms:save': ok(review),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(calls).toHaveLength(1));
    answers['rooms:list'] = ok({ rooms: [review], invalid: [], revisions: {} });
    expect(await act(() => result.current.create(review))).toBe(undefined);
    expect(result.current.state).toStrictEqual({ status: 'ready', rooms: [review], revisions: {} });
    answers['rooms:save'] = fail(refused);
    expect(await act(() => result.current.create(review))).toStrictEqual(refused);
    expect(calls.map((call) => call.channel)).toStrictEqual([
      'rooms:list',
      'rooms:save',
      'rooms:list',
      'rooms:save',
    ]);
  });

  test('[RMLIBK-BUS-U04] remove deletes by slug and lists again', async () => {
    const answers: Record<string, unknown> = {
      'rooms:list': ok({ rooms: [review], invalid: [], revisions: {} }),
      'rooms:remove': ok({ slug: 'review' }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(calls).toHaveLength(1));
    answers['rooms:list'] = ok({ rooms: [], invalid: [], revisions: {} });
    await act(() => result.current.remove('review'));
    expect(result.current.state).toStrictEqual({ status: 'ready', rooms: [], revisions: {} });
    expect(calls).toStrictEqual([
      list,
      { channel: 'rooms:remove', input: { slug: 'review' } },
      list,
    ]);
  });

  test('[RMLIBK-BUS-U05] with a project, lists, saves and removes the rooms of its .verbo', async () => {
    const calls = mainAnswering({
      'rooms:list': ok({ rooms: [review], invalid: [], revisions: {} }),
      'rooms:save': ok(review),
      'rooms:remove': ok({ slug: 'review' }),
    });
    const { result } = renderHook(() => useLibrary('/home/ana/loja'));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    await act(() => result.current.create(review));
    await act(() => result.current.remove('review'));
    expect(calls.map((call) => call.input)).toStrictEqual([
      { project: '/home/ana/loja' },
      { ...review, project: '/home/ana/loja' },
      { project: '/home/ana/loja' },
      { slug: 'review', project: '/home/ana/loja' },
      { project: '/home/ana/loja' },
    ]);
  });

  test('[RMLIBK-BUS-U06] whoever shows the rooms at the same time shares one read', async () => {
    const calls = mainAnswering({
      'rooms:list': ok({ rooms: [review], invalid: [], revisions: {} }),
    });
    const { result } = renderHook(() => [useLibrary().state, useLibrary().state]);
    const ready = { status: 'ready', rooms: [review], revisions: {} };
    await waitFor(() => expect(result.current).toStrictEqual([ready, ready]));
    expect(calls).toStrictEqual([list]);
  });

  test('[RMLIBK-BUS-U07] a change the revision announces after mounting lists again; the count it mounts with does not', async () => {
    const calls = mainAnswering({
      'rooms:list': ok({ rooms: [review], invalid: [], revisions: {} }),
    });
    const { rerender } = renderHook(
      ({ count }) => useLibrary(undefined, { count, changed: () => {} }),
      {
        initialProps: { count: 2 },
      },
    );
    await waitFor(() => expect(calls).toStrictEqual([list]));
    rerender({ count: 3 });
    await waitFor(() => expect(calls).toStrictEqual([list, list]));
  });

  test('[RMLIBK-BUS-U08] switching to another project shows loading until its list arrives, not the list of the previous one', async () => {
    const calls = mainAnswering({
      'rooms:list': ok({ rooms: [review], invalid: [], revisions: {} }),
    });
    const { result, rerender } = renderHook(({ project }) => useLibrary(project), {
      initialProps: { project: '/home/ana/loja' },
    });
    const ready = { status: 'ready', rooms: [review], revisions: {} };
    await waitFor(() => expect(result.current.state).toStrictEqual(ready));
    rerender({ project: '/home/ana/blog' });
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    await waitFor(() => expect(result.current.state).toStrictEqual(ready));
    expect(calls.map((call) => call.input)).toStrictEqual([
      { project: '/home/ana/loja' },
      { project: '/home/ana/blog' },
    ]);
  });

  test('[RMLIBK-BUS-U09] without the server the list stays loading, and the connection coming back reads it again', async () => {
    const main = mainDeferring();
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(main.calls).toStrictEqual(['rooms:list']));
    act(() => main.answer(0, fail(offline)));
    act(() => bus.emit(hostEvents.restored.channel, {}));
    await waitFor(() => expect(main.calls).toStrictEqual(['rooms:list', 'rooms:list']));
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    act(() => main.answer(1, ok({ rooms: [review], invalid: [], revisions: {} })));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        rooms: [review],
        revisions: {},
      }),
    );
  });

  test('[RMLIBK-BUS-U10] a read failing without the server after the connection came back ends with the read after it', async () => {
    const main = mainDeferring();
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(main.calls).toStrictEqual(['rooms:list']));
    act(() => bus.emit(hostEvents.restored.channel, {}));
    act(() => main.answer(0, fail(offline)));
    await waitFor(() => expect(main.calls).toStrictEqual(['rooms:list', 'rooms:list']));
    act(() => main.answer(1, ok({ rooms: [review], invalid: [], revisions: {} })));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        rooms: [review],
        revisions: {},
      }),
    );
  });

  test('[RMLIBK-BUS-U11] once listed, losing the server keeps the list, and another failure is the failed state', async () => {
    const answers: Record<string, unknown> = {
      'rooms:list': ok({ rooms: [review], invalid: [], revisions: {} }),
      'rooms:remove': ok({ slug: 'review' }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useLibrary());
    const ready = { status: 'ready', rooms: [review], revisions: {} };
    await waitFor(() => expect(result.current.state).toStrictEqual(ready));
    answers['rooms:list'] = fail(offline);
    await act(() => result.current.remove('review'));
    expect(result.current.state).toStrictEqual(ready);
    answers['rooms:list'] = fail(linkRefused);
    act(() => bus.emit(hostEvents.restored.channel, {}));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: linkRefused }),
    );
    expect(calls).toStrictEqual([
      list,
      { channel: 'rooms:remove', input: { slug: 'review' } },
      list,
      list,
    ]);
  });

  test('[RMLIBK-BUS-U12] a server that does not come back: the connection giving up reads the list again and shows its error, not loading', async () => {
    const answers: Record<string, unknown> = { 'rooms:list': fail(offline) };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(calls).toStrictEqual([list]));
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    answers['rooms:list'] = fail(unreachable);
    act(() => bus.emit(hostEvents.unreachable.channel, {}));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: unreachable }),
    );
    expect(calls).toStrictEqual([list, list]);
  });
});
