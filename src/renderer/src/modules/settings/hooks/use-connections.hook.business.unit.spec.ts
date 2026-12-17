import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { hostEvents } from '../../../../../shared/contracts/host.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useConnections } from './use-connections.hook';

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

const personal = {
  id: 'personal',
  provider: 'claude-code',
  label: 'Pessoal',
  auth: 'subscription',
} as const;
const work = { id: 'work', provider: 'codex', label: 'Trabalho', auth: 'api-key' } as const;
const refused = { code: 'connection-invalid', message: 'Rótulo repetido.' };
const offline = { code: 'server-offline', message: 'O servidor do Verbo não está respondendo.' };
/** O que a conexão recusada devolve a cada chamada: a recusa do servidor, com o código dela. */
const linkRefused = { code: 'protocol-mismatch', message: 'O servidor fala o protocolo 1-1.' };
/** O que a conexão devolve depois de desistir de esperar o servidor. */
const unreachable = {
  code: 'server-unreachable',
  message: 'O servidor do Verbo não está respondendo.',
};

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

  test('[STCONK-BUS-U06] without the server the list stays loading, and the connection coming back reads it again', async () => {
    const main = mainDeferring();
    const { result } = renderHook(() => useConnections());
    await waitFor(() => expect(main.calls).toStrictEqual(['connections:list']));
    act(() => main.answer(0, fail(offline)));
    act(() => bus.emit(hostEvents.restored.channel, {}));
    await waitFor(() => expect(main.calls).toStrictEqual(['connections:list', 'connections:list']));
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    act(() => main.answer(1, ok({ connections: [personal, work] })));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        connections: [personal, work],
      }),
    );
  });

  test('[STCONK-BUS-U07] a read failing without the server after the connection came back ends with the read after it', async () => {
    const main = mainDeferring();
    const { result } = renderHook(() => useConnections());
    await waitFor(() => expect(main.calls).toStrictEqual(['connections:list']));
    act(() => bus.emit(hostEvents.restored.channel, {}));
    act(() => main.answer(0, fail(offline)));
    await waitFor(() => expect(main.calls).toStrictEqual(['connections:list', 'connections:list']));
    act(() => main.answer(1, ok({ connections: [work] })));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', connections: [work] }),
    );
  });

  test('[STCONK-BUS-U08] once listed, losing the server keeps the list, and another failure is the failed state', async () => {
    const answers: Record<string, unknown> = {
      'connections:list': ok({ connections: [personal, work] }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useConnections());
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    answers['connections:list'] = fail(offline);
    await act(() => result.current.reload());
    expect(result.current.state).toStrictEqual({
      status: 'ready',
      connections: [personal, work],
    });
    answers['connections:list'] = fail(linkRefused);
    act(() => bus.emit(hostEvents.restored.channel, {}));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: linkRefused }),
    );
    expect(calls).toStrictEqual([
      { channel: 'connections:list', input: {} },
      { channel: 'connections:list', input: {} },
      { channel: 'connections:list', input: {} },
    ]);
  });

  test('[STCONK-BUS-U09] a server that does not come back: the connection giving up reads the list again and shows its error, not loading', async () => {
    const answers: Record<string, unknown> = { 'connections:list': fail(offline) };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useConnections());
    await waitFor(() =>
      expect(calls.map((call) => call.channel)).toStrictEqual(['connections:list']),
    );
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    answers['connections:list'] = fail(unreachable);
    act(() => bus.emit(hostEvents.unreachable.channel, {}));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: unreachable }),
    );
    expect(calls.map((call) => call.channel)).toStrictEqual([
      'connections:list',
      'connections:list',
    ]);
  });
});
