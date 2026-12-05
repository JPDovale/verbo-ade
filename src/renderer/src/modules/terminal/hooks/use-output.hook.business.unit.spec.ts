import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { hostEvents } from '../../../../../shared/contracts/host.contract';
import { sandboxesEvents } from '../../../../../shared/contracts/sandboxes.contract';
import { testsEvents } from '../../../../../shared/contracts/tests.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { ok } from '../../../../../shared/kernel/result';
import { useOutput } from './use-output.hook';

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

/** A ponte com o servidor dando os pedaços na ordem, anotando cada pedido. */
function answering(pieces: readonly { text: string; start: number; next: number }[]): unknown[] {
  const inputs: unknown[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (_channel, input) => {
      inputs.push(input);
      return Promise.resolve(ok(pieces[inputs.length - 1] ?? { text: '', start: 99, next: 99 }));
    },
    bus.subscribe,
  );
  return inputs;
}

/** Uma tela que anota o que recebe. */
function screenOf(written: string[]) {
  return { write: (data: string) => written.push(data), reset: () => written.push('reset') };
}

describe('useOutput', () => {
  test('[HOUTP-BUS-U01] writes the colored output and, at each notice that the app wrote, only what came after the cursor; a piece that does not continue redraws the screen', async () => {
    const inputs = answering([
      { text: 'a\n', start: 0, next: 2 },
      { text: 'b\n', start: 2, next: 4 },
      { text: 'novo\n', start: 0, next: 5 },
    ]);
    const written: string[] = [];
    const { result } = renderHook(() => useOutput({ sandbox: 'loja' }));
    const off = result.current(screenOf(written));
    await waitFor(() => expect(written).toStrictEqual(['a\r\n']));
    act(() => bus.emit(sandboxesEvents.wrote.channel, { id: 'outro' }));
    act(() => bus.emit(sandboxesEvents.wrote.channel, { id: 'loja' }));
    await waitFor(() => expect(written).toStrictEqual(['a\r\n', 'b\r\n']));
    act(() => bus.emit(hostEvents.restored.channel, {}));
    await waitFor(() => expect(written).toStrictEqual(['a\r\n', 'b\r\n', 'reset', 'novo\r\n']));
    off();
    expect(inputs).toStrictEqual([
      { id: 'loja', colored: true },
      { id: 'loja', colored: true, from: 2 },
      { id: 'loja', colored: true, from: 4 },
    ]);
  });

  test('[HOUTP-BUS-U02] a test run is read again when it writes or changes; after the screen goes, notices read nothing', async () => {
    const inputs = answering([
      { text: 'começo\n', start: 0, next: 7 },
      { text: 'fim\n', start: 7, next: 11 },
    ]);
    const written: string[] = [];
    const { result } = renderHook(() => useOutput({ run: 't-t1' }));
    const off = result.current(screenOf(written));
    await waitFor(() => expect(written).toStrictEqual(['começo\r\n']));
    act(() => bus.emit(testsEvents.changed.channel, { project: '/home/ana/loja', id: 't-t1' }));
    await waitFor(() => expect(written).toStrictEqual(['começo\r\n', 'fim\r\n']));
    off();
    act(() => bus.emit(testsEvents.wrote.channel, { id: 't-t1' }));
    expect(inputs).toStrictEqual([
      { id: 't-t1', colored: true },
      { id: 't-t1', colored: true, from: 7 },
    ]);
  });
});
