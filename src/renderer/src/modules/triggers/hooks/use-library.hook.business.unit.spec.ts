import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Trigger } from '../../../../../shared/schemas/trigger.schema';
import { useLibrary } from './use-library.hook';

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

const REVIEW: Trigger = {
  project: '/home/ana/loja',
  slug: 'revisao',
  name: 'Revisão',
  agent: 'vega',
  cron: '0 9 * * 1-5',
  timezone: 'America/Sao_Paulo',
  armed: true,
  next: '2026-12-04T12:00:00.000Z',
  running: false,
  runs: [],
};

const RUN = {
  scheduled: '2026-12-03T14:00:00.000Z',
  at: '2026-12-03T14:00:00.000Z',
  late: false,
  manual: true,
  chat: '2026-12-03-t1',
};

describe('useLibrary', () => {
  test('[TGHOOK-BUS-U01] starts loading, then lists the triggers of the project; a failure is the failed state', async () => {
    const calls = mainAnswering({ 'triggers:list': ok({ triggers: [REVIEW], invalid: [] }) });
    const { result } = renderHook(() => useLibrary('/home/ana/loja', 60_000));
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    await waitFor(() => expect(result.current.triggers).toStrictEqual([REVIEW]));
    expect(calls).toStrictEqual([
      { channel: 'triggers:list', input: { project: '/home/ana/loja' } },
    ]);
    const broken = { code: 'invalid-trigger-state', message: 'triggers.json: (raiz): ruim' };
    mainAnswering({ 'triggers:list': fail(broken) });
    const failed = renderHook(() => useLibrary(undefined, 60_000));
    await waitFor(() =>
      expect(failed.result.current.state).toStrictEqual({ status: 'failed', error: broken }),
    );
    expect(failed.result.current.triggers).toStrictEqual([]);
  });

  test('[TGHOOK-BUS-U02] saving, turning on, firing and removing call the server and list again', async () => {
    const calls = mainAnswering({
      'triggers:list': ok({ triggers: [REVIEW], invalid: [] }),
      'triggers:save': ok(REVIEW),
      'triggers:arm': ok({ ...REVIEW, armed: false }),
      'triggers:fire': ok(RUN),
      'triggers:remove': ok({ project: '/home/ana/loja', slug: 'revisao' }),
    });
    const { result } = renderHook(() => useLibrary(undefined, 60_000));
    await waitFor(() => expect(calls).toHaveLength(1));
    const file = { name: 'Revisão', agent: 'vega', cron: '0 9 * * 1-5', timezone: 'UTC' };
    expect(await act(() => result.current.save('/home/ana/loja', file))).toBe(undefined);
    expect(await act(() => result.current.save('/home/ana/loja', file, 'revisao'))).toBe(undefined);
    expect(await act(() => result.current.arm('/home/ana/loja', 'revisao', false))).toBe(undefined);
    expect(await act(() => result.current.fire('/home/ana/loja', 'revisao'))).toBe(undefined);
    expect(await act(() => result.current.remove('/home/ana/loja', 'revisao'))).toBe(undefined);
    expect(calls.map((call) => call.channel)).toStrictEqual([
      'triggers:list',
      'triggers:save',
      'triggers:list',
      'triggers:save',
      'triggers:list',
      'triggers:arm',
      'triggers:list',
      'triggers:fire',
      'triggers:list',
      'triggers:remove',
      'triggers:list',
    ]);
    expect(calls[1]?.input).toStrictEqual({ project: '/home/ana/loja', ...file });
    expect(calls[3]?.input).toStrictEqual({ project: '/home/ana/loja', ...file, slug: 'revisao' });
    expect(calls[5]?.input).toStrictEqual({
      project: '/home/ana/loja',
      slug: 'revisao',
      on: false,
    });
  });

  test('[TGHOOK-BUS-U03] an action the server refuses hands back the error', async () => {
    const refused = { code: 'not-fired', message: 'A execução anterior ainda está rodando.' };
    mainAnswering({
      'triggers:list': ok({ triggers: [REVIEW], invalid: [] }),
      'triggers:fire': fail(refused),
    });
    const { result } = renderHook(() => useLibrary(undefined, 60_000));
    await waitFor(() => expect(result.current.triggers).toStrictEqual([REVIEW]));
    expect(await act(() => result.current.fire('/home/ana/loja', 'revisao'))).toStrictEqual(
      refused,
    );
  });
});
