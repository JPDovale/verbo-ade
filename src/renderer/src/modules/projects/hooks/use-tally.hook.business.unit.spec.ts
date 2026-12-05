import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { sandboxesEvents } from '../../../../../shared/contracts/sandboxes.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { ok } from '../../../../../shared/kernel/result';
import { useTally } from './use-tally.hook';

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o servidor respondendo sempre o que está em `main.answer`. */
function mainAnswering(main: { answer: unknown }): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (channel, input) => {
      calls.push({ channel, input });
      return Promise.resolve(main.answer);
    },
    bus.subscribe,
  );
  return calls;
}

describe('useTally', () => {
  test('[USETAL-BUS-U01] counts nothing until the server answers, then shows its counts', async () => {
    const calls = mainAnswering({ answer: ok({ running: 2, moving: 1, up: 2 }) });
    const { result, unmount } = renderHook(() => useTally('/repos/loja'));
    expect(result.current).toStrictEqual({ running: 0, moving: 0, up: 0 });
    await waitFor(() => expect(result.current).toStrictEqual({ running: 2, moving: 1, up: 2 }));
    expect(calls).toStrictEqual([
      { channel: 'sandboxes:tally', input: { project: '/repos/loja' } },
    ]);
    unmount();
  });

  test('[USETAL-BUS-U02] counts again when a sandbox changes', async () => {
    const main: { answer: unknown } = { answer: ok({ running: 0, moving: 1, up: 1 }) };
    mainAnswering(main);
    const { result, unmount } = renderHook(() => useTally('/repos/blog'));
    await waitFor(() => expect(result.current.moving).toBe(1));
    main.answer = ok({ running: 1, moving: 0, up: 1 });
    act(() => bus.emit(sandboxesEvents.changed.channel, { id: 'blog-t1' }));
    await waitFor(() => expect(result.current).toStrictEqual({ running: 1, moving: 0, up: 1 }));
    unmount();
  });
});
