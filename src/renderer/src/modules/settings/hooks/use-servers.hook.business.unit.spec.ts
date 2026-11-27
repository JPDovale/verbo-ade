import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useServers } from './use-servers.hook';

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

const info = { id: 'srv-1', name: 'casa', version: '0.1.0', build: 'abc' };
const local = {
  id: 'local',
  name: 'Esta máquina',
  address: null,
  state: 'connected',
  info,
  error: null,
} as const;
const vm = {
  id: 'vm',
  name: 'VM',
  address: 'ws://10.0.0.2:7420',
  state: null,
  info: null,
  error: null,
} as const;
const onlyLocal = { active: 'local', servers: [local] };
const both = { active: 'local', servers: [local, vm] };
const refused = { code: 'pairing-refused', message: 'Código inválido.' };

describe('useServers', () => {
  test('[USESER-BUS-U01] starts loading, then lists the known servers once', async () => {
    const calls = mainAnswering({ 'servers:list': ok(both) });
    const { result } = renderHook(() => useServers());
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', list: both }),
    );
    expect(calls).toStrictEqual([{ channel: 'servers:list', input: {} }]);
  });

  test('[USESER-BUS-U02] a failed list becomes the failed state, with the error', async () => {
    mainAnswering({ 'servers:list': fail(refused) });
    const { result } = renderHook(() => useServers());
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: refused }),
    );
  });

  test('[USESER-BUS-U03] add pairs with the remote and keeps the new list; a refusal comes back and the list stays', async () => {
    const answers: Record<string, unknown> = {
      'servers:list': ok(onlyLocal),
      'servers:add': ok(both),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useServers());
    await waitFor(() => expect(calls).toHaveLength(1));
    const form = { name: 'VM', address: 'ws://10.0.0.2:7420', code: 'K7P2' };
    expect(await act(() => result.current.add(form))).toBe(undefined);
    expect(result.current.state).toStrictEqual({ status: 'ready', list: both });
    answers['servers:add'] = fail(refused);
    expect(await act(() => result.current.add(form))).toStrictEqual(refused);
    expect(result.current.state).toStrictEqual({ status: 'ready', list: both });
    expect(calls).toStrictEqual([
      { channel: 'servers:list', input: {} },
      { channel: 'servers:add', input: form },
      { channel: 'servers:add', input: form },
    ]);
  });

  test('[USESER-BUS-U04] remove drops a remote by id and keeps the list that comes back', async () => {
    const calls = mainAnswering({
      'servers:list': ok(both),
      'servers:remove': ok(onlyLocal),
    });
    const { result } = renderHook(() => useServers());
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(await act(() => result.current.remove('vm'))).toBe(undefined);
    expect(result.current.state).toStrictEqual({ status: 'ready', list: onlyLocal });
    expect(calls).toStrictEqual([
      { channel: 'servers:list', input: {} },
      { channel: 'servers:remove', input: { id: 'vm' } },
    ]);
  });

  test('[USESER-BUS-U05] select switches the active server and reloads the interface; a refusal does not reload', async () => {
    const answers: Record<string, unknown> = {
      'servers:list': ok(both),
      'servers:select': fail(refused),
    };
    const calls = mainAnswering(answers);
    const reloads: string[] = [];
    const { result } = renderHook(() => useServers({ reload: () => reloads.push('reload') }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(await act(() => result.current.select('vm'))).toStrictEqual(refused);
    expect(reloads).toStrictEqual([]);
    answers['servers:select'] = ok({ active: 'vm', servers: [local, vm] });
    expect(await act(() => result.current.select('vm'))).toBe(undefined);
    expect(reloads).toStrictEqual(['reload']);
    expect(calls).toStrictEqual([
      { channel: 'servers:list', input: {} },
      { channel: 'servers:select', input: { id: 'vm' } },
      { channel: 'servers:select', input: { id: 'vm' } },
    ]);
  });

  test('[USESER-BUS-U06] while the active server is connecting, the list is read again until it settles', async () => {
    const connecting = {
      active: 'local',
      servers: [{ ...local, state: 'connecting', info: null }],
    };
    const replies = [ok(connecting), ok(connecting)];
    const calls: string[] = [];
    window.verbo = bridgeOf(verboContracts, (channel) => {
      calls.push(channel);
      return Promise.resolve(replies.shift() ?? ok(onlyLocal));
    });
    const { result } = renderHook(() => useServers({ every: 20 }));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', list: onlyLocal }),
    );
    expect(calls).toStrictEqual(['servers:list', 'servers:list', 'servers:list']);
  });
});
