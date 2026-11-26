import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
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
  window.imago = bridgeOf(imagoContracts, (channel, input) => {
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

  test('[STCONK-BUS-U03] add registers the account, reloads the list and returns no error', async () => {
    const answers: Record<string, unknown> = {
      'connections:list': ok({ connections: [] }),
      'connections:add': ok(personal),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useConnections());
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', connections: [] }),
    );
    answers['connections:list'] = ok({ connections: [personal] });
    const outcome = await act(() =>
      result.current.add({ provider: 'claude-code', auth: 'subscription', label: 'Pessoal' }),
    );
    expect(outcome).toBe(undefined);
    expect(result.current.state).toStrictEqual({ status: 'ready', connections: [personal] });
    expect(calls).toStrictEqual([
      { channel: 'connections:list', input: {} },
      {
        channel: 'connections:add',
        input: { provider: 'claude-code', auth: 'subscription', label: 'Pessoal' },
      },
      { channel: 'connections:list', input: {} },
    ]);
  });

  test('[STCONK-BUS-U04] a refused add still reloads the list and returns the error', async () => {
    const answers: Record<string, unknown> = {
      'connections:list': ok({ connections: [personal] }),
      'connections:add': fail(refused),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useConnections());
    await waitFor(() => expect(calls).toHaveLength(1));
    answers['connections:list'] = fail({ code: 'connections-unreadable', message: 'Sem pasta.' });
    const outcome = await act(() =>
      result.current.add({ provider: 'codex', auth: 'api-key', label: 'Trabalho', apiKey: 'sk-1' }),
    );
    expect(outcome).toStrictEqual(refused);
    expect(result.current.state).toStrictEqual({
      status: 'failed',
      error: { code: 'connections-unreadable', message: 'Sem pasta.' },
    });
    expect(calls).toStrictEqual([
      { channel: 'connections:list', input: {} },
      {
        channel: 'connections:add',
        input: { provider: 'codex', auth: 'api-key', label: 'Trabalho', apiKey: 'sk-1' },
      },
      { channel: 'connections:list', input: {} },
    ]);
  });

  test('[STCONK-BUS-U05] remove deletes the account by id, reloads the list and returns no error', async () => {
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

  test('[STCONK-BUS-U06] a refused remove still reloads the list and returns the error', async () => {
    const calls = mainAnswering({
      'connections:list': ok({ connections: [work] }),
      'connections:remove': fail(refused),
    });
    const { result } = renderHook(() => useConnections());
    await waitFor(() => expect(calls).toHaveLength(1));
    const outcome = await act(() => result.current.remove('work'));
    expect(outcome).toStrictEqual(refused);
    expect(calls).toStrictEqual([
      { channel: 'connections:list', input: {} },
      { channel: 'connections:remove', input: { id: 'work' } },
      { channel: 'connections:list', input: {} },
    ]);
  });
});
