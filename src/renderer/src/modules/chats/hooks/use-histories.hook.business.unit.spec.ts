import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { chatsEvents } from '../../../../../shared/contracts/chats.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useHistories } from './use-histories.hook';

afterEach(cleanup);

const bus = new Bus();

const chat = {
  id: 'a',
  title: 'Oi',
  runtime: { provider: 'codex', model: 'gpt-6.2-sol' },
  createdAt: '2026-12-05T10:00:00.000Z',
};
const one = { type: 'user', at: '2026-12-05T10:00:01.000Z', text: 'Oi', images: [] };
const two = { type: 'text', at: '2026-12-05T10:00:02.000Z', text: 'Olá' };

function historyOf(events: readonly unknown[], from = 0, running = false) {
  return { chat, from, events, connection: null, running, partial: null, pending: null };
}

/** O servidor dando as respostas na ordem, anotando cada pedido. */
function answering(answers: readonly unknown[]): unknown[] {
  const asked: unknown[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (_channel, input) => {
      asked.push(input);
      return Promise.resolve(answers[asked.length - 1]);
    },
    bus.subscribe,
  );
  return asked;
}

describe('useHistories', () => {
  test('[USEHIS-BUS-U01] reads each chat whole, then only what came after, joining it at the end', async () => {
    const asked = answering([
      ok(historyOf([one])),
      ok(historyOf([], 0)),
      ok(historyOf([two], 1, true)),
    ]);
    const { result } = renderHook(() => useHistories(['a', 'b']));
    await waitFor(() => expect(result.current.loaded.size).toBe(2));
    act(() => bus.emit(chatsEvents.recorded.channel, { id: 'a' }));
    await waitFor(() =>
      expect(result.current.loaded.get('a')).toStrictEqual({
        status: 'ready',
        history: historyOf([one, two], 0, true),
      }),
    );
    expect(asked).toStrictEqual([{ id: 'a' }, { id: 'b' }, { id: 'a', after: 1 }]);
  });

  test('[USEHIS-BUS-U02] a chat that cannot be read is the failed state; reload reads one at once', async () => {
    const refused = { code: 'not-found', message: 'Não existe.' };
    const asked = answering([fail(refused), ok(historyOf([one]))]);
    const { result } = renderHook(() => useHistories(['a']));
    await waitFor(() =>
      expect(result.current.loaded.get('a')).toStrictEqual({ status: 'failed', error: refused }),
    );
    await act(() => result.current.reload('a'));
    expect(result.current.loaded.get('a')).toStrictEqual({
      status: 'ready',
      history: historyOf([one]),
    });
    expect(asked).toStrictEqual([{ id: 'a' }, { id: 'a' }]);
  });
});
