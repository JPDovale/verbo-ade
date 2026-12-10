import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Room } from '../../../../../shared/schemas/room.schema';
import { useLibrary } from './use-library.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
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
});
