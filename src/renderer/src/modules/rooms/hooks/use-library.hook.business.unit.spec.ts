import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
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
  window.imago = bridgeOf(imagoContracts, (channel, input) => {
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
    const calls = mainAnswering({ 'rooms:list': ok({ rooms: [review], invalid: [] }) });
    const { result } = renderHook(() => useLibrary());
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', rooms: [review] }),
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
      'rooms:list': ok({ rooms: [], invalid: [] }),
      'rooms:save': ok(review),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(calls).toHaveLength(1));
    answers['rooms:list'] = ok({ rooms: [review], invalid: [] });
    expect(await act(() => result.current.create(review))).toBe(undefined);
    expect(result.current.state).toStrictEqual({ status: 'ready', rooms: [review] });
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
      'rooms:list': ok({ rooms: [review], invalid: [] }),
      'rooms:remove': ok({ slug: 'review' }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(calls).toHaveLength(1));
    answers['rooms:list'] = ok({ rooms: [], invalid: [] });
    await act(() => result.current.remove('review'));
    expect(result.current.state).toStrictEqual({ status: 'ready', rooms: [] });
    expect(calls).toStrictEqual([
      list,
      { channel: 'rooms:remove', input: { slug: 'review' } },
      list,
    ]);
  });
});
