import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../shared/bridge/verbo.bridge';
import { sandboxesEvents } from '../../../../shared/contracts/sandboxes.contract';
import { bridgeOf } from '../../../../shared/kernel/bridge';
import { Bus } from '../../../../shared/kernel/bus';
import type { Piece } from '../../../../shared/kernel/cursor';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { useLogText } from './use-log-text.hook';

afterEach(cleanup);

const bus = new Bus();
const watch = [{ channel: sandboxesEvents.wrote.channel }] as const;

/** Uma saída que devolve os pedaços na ordem, anotando de onde cada leitura pediu. */
function feed(
  pieces: readonly Result<Piece, AppError>[],
  asked: unknown[],
): (from: number | undefined) => Promise<Result<Piece, AppError>> {
  window.verbo = bridgeOf(verboContracts, () => Promise.resolve(null), bus.subscribe);
  return (from: number | undefined) => {
    asked.push(from);
    return Promise.resolve(pieces[asked.length - 1] ?? fail({ code: 'x', message: 'acabou' }));
  };
}

describe('useLogText', () => {
  test('[USEL0-BUS-U01] reads the output whole, then at each notice only what came after the cursor', async () => {
    const asked: unknown[] = [];
    const read = feed(
      [ok({ text: 'a', start: 0, next: 1 }), ok({ text: 'b', start: 1, next: 2 })],
      asked,
    );
    const { result } = renderHook(() => useLogText('log/x', read, watch));
    await waitFor(() => expect(result.current).toBe('a'));
    act(() => bus.emit(sandboxesEvents.wrote.channel, { id: 'x' }));
    await waitFor(() => expect(result.current).toBe('ab'));
    expect(asked).toStrictEqual([undefined, 1]);
  });

  test('[USEL0-BUS-U02] a piece that does not continue what was read stands alone; a failed read keeps the text', async () => {
    const asked: unknown[] = [];
    const read = feed(
      [ok({ text: 'velho', start: 0, next: 5 }), ok({ text: 'novo', start: 0, next: 4 })],
      asked,
    );
    const { result } = renderHook(() => useLogText('log/y', read, watch));
    await waitFor(() => expect(result.current).toBe('velho'));
    act(() => bus.emit(sandboxesEvents.wrote.channel, { id: 'y' }));
    await waitFor(() => expect(result.current).toBe('novo'));
    act(() => bus.emit(sandboxesEvents.wrote.channel, { id: 'y' }));
    await waitFor(() => expect(asked).toStrictEqual([undefined, 5, 4]));
    expect(result.current).toBe('novo');
  });
});
