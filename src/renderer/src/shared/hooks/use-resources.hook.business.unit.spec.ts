import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../shared/bridge/verbo.bridge';
import { chatsEvents } from '../../../../shared/contracts/chats.contract';
import { hostEvents } from '../../../../shared/contracts/host.contract';
import { bridgeOf } from '../../../../shared/kernel/bridge';
import { Bus } from '../../../../shared/kernel/bus';
import { useResources, type Resource } from './use-resources.hook';

afterEach(cleanup);

/** Uma ponte nova (um store novo) com os avisos de `bus`. */
function bridged(): Bus {
  const bus = new Bus();
  window.verbo = bridgeOf(verboContracts, () => Promise.resolve(null), bus.subscribe);
  return bus;
}

/** Um recurso que conta as leituras: cada uma devolve o que `source.value` tiver. */
function counted(source: { value: string }, reads: string[], name = 'a'): Resource<string> {
  return {
    load: (current) => {
      reads.push(`${name}:${current ?? '-'}`);
      return Promise.resolve(source.value);
    },
    watch: [{ channel: chatsEvents.changed.channel, when: (data) => data.id === name }],
  };
}

describe('useResources', () => {
  test('[USERES-BUS-U01] a key is read once for everyone who shows it, and again for all at each of its events', async () => {
    const bus = bridged();
    const source = { value: 'um' };
    const reads: string[] = [];
    const one = renderHook(() => useResources(['k/a'], () => counted(source, reads)));
    const other = renderHook(() => useResources(['k/a'], () => counted(source, reads)));
    await waitFor(() => expect(other.result.current.values.get('k/a')).toBe('um'));
    source.value = 'dois';
    act(() => bus.emit(chatsEvents.changed.channel, { id: 'b' }));
    act(() => bus.emit(chatsEvents.changed.channel, { id: 'a' }));
    await waitFor(() => expect(one.result.current.values.get('k/a')).toBe('dois'));
    expect(other.result.current.values.get('k/a')).toBe('dois');
    expect(reads).toStrictEqual(['a:-', 'a:um']);
  });

  test('[USERES-BUS-U02] the connection coming back reads every key again', async () => {
    const bus = bridged();
    const source = { value: 'um' };
    const reads: string[] = [];
    renderHook(() => useResources(['k/a'], () => counted(source, reads)));
    await waitFor(() => expect(reads).toStrictEqual(['a:-']));
    act(() => bus.emit(hostEvents.restored.channel, {}));
    await waitFor(() => expect(reads).toStrictEqual(['a:-', 'a:um']));
  });

  test('[USERES-BUS-U03] a read asked during another becomes one more read right after it', async () => {
    const bus = bridged();
    const gates: (() => void)[] = [];
    const reads: string[] = [];
    const slow: Resource<string> = {
      load: () =>
        new Promise((resolve) => {
          reads.push('read');
          gates.push(() => resolve(`v${String(reads.length)}`));
        }),
      watch: [{ channel: chatsEvents.changed.channel }],
    };
    const { result } = renderHook(() => useResources(['k/slow'], () => slow));
    await waitFor(() => expect(reads).toStrictEqual(['read']));
    act(() => bus.emit(chatsEvents.changed.channel, { id: 'x' }));
    act(() => bus.emit(chatsEvents.changed.channel, { id: 'y' }));
    act(() => gates[0]?.());
    await waitFor(() => expect(reads).toStrictEqual(['read', 'read']));
    act(() => gates[1]?.());
    await waitFor(() => expect(result.current.values.get('k/slow')).toBe('v2'));
    expect(reads).toStrictEqual(['read', 'read']);
  });

  test('[USERES-BUS-U04] the same value keeps the same map (nobody redraws); a failed read keeps what there was', async () => {
    const bus = bridged();
    const answers: (() => Promise<string>)[] = [
      () => Promise.resolve('um'),
      () => Promise.resolve('um'),
      () => Promise.reject(new Error('caiu')),
    ];
    const reads: string[] = [];
    const flaky: Resource<string> = {
      load: () => {
        reads.push('read');
        return answers[reads.length - 1]?.() ?? Promise.resolve('fim');
      },
      watch: [{ channel: chatsEvents.changed.channel }],
    };
    const { result } = renderHook(() => useResources(['k/f'], () => flaky));
    await waitFor(() => expect(result.current.values.get('k/f')).toBe('um'));
    const first = result.current.values;
    act(() => bus.emit(chatsEvents.changed.channel, { id: 'x' }));
    await waitFor(() => expect(reads.length).toBe(2));
    act(() => bus.emit(chatsEvents.changed.channel, { id: 'x' }));
    await waitFor(() => expect(reads.length).toBe(3));
    await act(() => Promise.resolve());
    expect(result.current.values).toBe(first);
  });

  test('[USERES-BUS-U05] the last one to stop showing a key takes it out: its events read nothing, and showing it again reads it anew', async () => {
    const bus = bridged();
    const source = { value: 'um' };
    const reads: string[] = [];
    const first = renderHook(() => useResources(['k/a'], () => counted(source, reads)));
    await waitFor(() => expect(first.result.current.values.get('k/a')).toBe('um'));
    first.unmount();
    act(() => bus.emit(chatsEvents.changed.channel, { id: 'a' }));
    const again = renderHook(() => useResources(['k/a'], () => counted(source, reads)));
    expect(again.result.current.values.get('k/a')).toBe(undefined);
    await waitFor(() => expect(again.result.current.values.get('k/a')).toBe('um'));
    expect(reads).toStrictEqual(['a:-', 'a:-']);
  });

  test('[USERES-BUS-U06] put places a value an action already handed back, and reload reads a key at once', async () => {
    bridged();
    const source = { value: 'um' };
    const reads: string[] = [];
    const { result } = renderHook(() => useResources(['k/a'], () => counted(source, reads)));
    await waitFor(() => expect(result.current.values.get('k/a')).toBe('um'));
    act(() => result.current.put('k/a', 'posto'));
    expect(result.current.values.get('k/a')).toBe('posto');
    source.value = 'relido';
    await act(() => result.current.reload('k/a'));
    expect(result.current.values.get('k/a')).toBe('relido');
    await act(() => result.current.reload('k/nada'));
    expect(reads).toStrictEqual(['a:-', 'a:posto']);
  });

  test('[USERES-BUS-U07] each bridge has its own store: what one read does not leak into another', async () => {
    bridged();
    const reads: string[] = [];
    const before = renderHook(() =>
      useResources(['k/a'], () => counted({ value: 'velho' }, reads)),
    );
    await waitFor(() => expect(before.result.current.values.get('k/a')).toBe('velho'));
    bridged();
    const after = renderHook(() => useResources(['k/a'], () => counted({ value: 'novo' }, reads)));
    await waitFor(() => expect(after.result.current.values.get('k/a')).toBe('novo'));
    expect(reads).toStrictEqual(['a:-', 'a:-']);
  });

  test('[USERES-BUS-U08] the connection giving up on the server reads every key again (for the error to show)', async () => {
    const bus = bridged();
    const source = { value: 'um' };
    const reads: string[] = [];
    const { result } = renderHook(() => useResources(['k/a'], () => counted(source, reads)));
    await waitFor(() => expect(reads).toStrictEqual(['a:-']));
    source.value = 'falhou';
    act(() => bus.emit(hostEvents.unreachable.channel, {}));
    await waitFor(() => expect(result.current.values.get('k/a')).toBe('falhou'));
    expect(reads).toStrictEqual(['a:-', 'a:um']);
  });

  test('[USERES-BUS-U09] a reload asked right as a read ends is not lost: the key is read again', async () => {
    bridged();
    const reads: string[] = [];
    const gates: ((value: string) => void)[] = [];
    const slow: Resource<string> = {
      load: () =>
        new Promise((resolve) => {
          reads.push('read');
          gates.push(resolve);
        }),
      watch: [],
    };
    const { result } = renderHook(() => useResources(['k/a'], () => slow));
    await waitFor(() => expect(reads).toStrictEqual(['read']));
    const { reload } = result.current;
    gates[0]?.('v1');
    // Algumas voltas de microtarefa: a leitura já acabou, mas ainda contaria como em andamento se o
    // fim dela fosse marcado só depois (o pedido viraria um `again` numa leitura acabada, e se perderia).
    await Promise.resolve().then(() => null);
    void reload('k/a');
    await waitFor(() => expect(reads).toStrictEqual(['read', 'read']));
  });

  test('[USERES-BUS-U10] a read that throws before giving its promise does not lock the key: the next reload reads again', async () => {
    bridged();
    const reads: string[] = [];
    const throwing: Resource<string> = {
      load: () => {
        reads.push('read');
        throw new Error('quebrou');
      },
      watch: [],
    };
    const { result } = renderHook(() => useResources(['k/a'], () => throwing));
    await waitFor(() => expect(reads).toStrictEqual(['read']));
    await act(() => result.current.reload('k/a'));
    expect(reads).toStrictEqual(['read', 'read']);
  });
});
