import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useConnections } from './use-connections.hook';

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

const personal = {
  id: 'personal',
  provider: 'claude-code',
  label: 'Pessoal',
  auth: 'subscription',
} as const;
const work = { id: 'work', provider: 'codex', label: 'Trabalho', auth: 'api-key' } as const;
const refused = { code: 'connection-invalid', message: 'Rótulo repetido.' };

describe('useConnections', () => {
  test('[STCONK-BUS-U01] starts loading, lists the accounts once and keeps them', async () => {
    const calls = mainAnswering({ 'connections:list': ok({ connections: [personal, work] }) });
    const { result } = renderHook(() => useConnections());
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        connections: [personal, work],
      }),
    );
    expect(calls).toStrictEqual([{ channel: 'connections:list', input: {} }]);
  });

  test('[STCONK-BUS-U02] a failed list becomes the failed state, with the error', async () => {
    mainAnswering({ 'connections:list': fail(refused) });
    const { result } = renderHook(() => useConnections());
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: refused }),
    );
  });

  test('[STCONK-BUS-U03] reload lists the accounts again', async () => {
    const answers: Record<string, unknown> = { 'connections:list': ok({ connections: [] }) };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useConnections());
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', connections: [] }),
    );
    answers['connections:list'] = ok({ connections: [work] });
    const outcome = await act(() => result.current.reload());
    expect(outcome).toBe(undefined);
    expect(result.current.state).toStrictEqual({ status: 'ready', connections: [work] });
    expect(calls).toStrictEqual([
      { channel: 'connections:list', input: {} },
      { channel: 'connections:list', input: {} },
    ]);
  });

  test('[STCONK-BUS-U04] remove deletes the account by id and reloads the list', async () => {
    const answers: Record<string, unknown> = {
      'connections:list': ok({ connections: [personal, work] }),
      'connections:remove': ok({ id: 'work' }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useConnections());
    await waitFor(() => expect(calls).toHaveLength(1));
    answers['connections:list'] = ok({ connections: [personal] });
    const outcome = await act(() => result.current.remove('work'));
    expect(outcome).toBe(undefined);
    expect(result.current.state).toStrictEqual({ status: 'ready', connections: [personal] });
    expect(calls).toStrictEqual([
      { channel: 'connections:list', input: {} },
      { channel: 'connections:remove', input: { id: 'work' } },
      { channel: 'connections:list', input: {} },
    ]);
  });

  test('[STCONK-BUS-U05] a refused remove still reloads the list', async () => {
    const answers: Record<string, unknown> = {
      'connections:list': ok({ connections: [work] }),
      'connections:remove': fail(refused),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useConnections());
    await waitFor(() => expect(calls).toHaveLength(1));
    answers['connections:list'] = fail({ code: 'connections-unreadable', message: 'Sem pasta.' });
    await act(() => result.current.remove('work'));
    expect(result.current.state).toStrictEqual({
      status: 'failed',
      error: { code: 'connections-unreadable', message: 'Sem pasta.' },
    });
    expect(calls).toStrictEqual([
      { channel: 'connections:list', input: {} },
      { channel: 'connections:remove', input: { id: 'work' } },
      { channel: 'connections:list', input: {} },
    ]);
  });
});
