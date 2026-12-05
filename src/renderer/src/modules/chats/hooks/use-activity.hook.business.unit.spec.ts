import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { chatsEvents } from '../../../../../shared/contracts/chats.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useActivity } from './use-activity.hook';

afterEach(cleanup);

describe('useActivity', () => {
  test('[CHACTK-BUS-U01] reads what the chats are doing on mount and again when the server says a chat changed', async () => {
    const main: { answer: unknown } = {
      answer: ok({ working: ['c1'], asking: [], approving: [], unread: [] }),
    };
    const calls: string[] = [];
    const bus = new Bus();
    window.verbo = bridgeOf(
      verboContracts,
      (channel) => {
        calls.push(channel);
        return Promise.resolve(main.answer);
      },
      bus.subscribe,
    );
    const { result } = renderHook(() => useActivity());
    await waitFor(() =>
      expect(result.current).toStrictEqual({
        working: ['c1'],
        asking: [],
        approving: [],
        unread: [],
      }),
    );
    main.answer = ok({ working: [], asking: [], approving: [], unread: ['c1'] });
    act(() => bus.emit(chatsEvents.changed.channel, { id: 'c1' }));
    await waitFor(() =>
      expect(result.current).toStrictEqual({
        working: [],
        asking: [],
        approving: [],
        unread: ['c1'],
      }),
    );
    expect(calls).toStrictEqual(['chats:activity', 'chats:activity']);
  });

  test('[CHACTK-BUS-U02] a failed read keeps what there was (nothing, at first)', async () => {
    const calls: string[] = [];
    window.verbo = bridgeOf(verboContracts, (channel) => {
      calls.push(channel);
      return Promise.resolve(fail({ code: 'io-failed', message: 'sem processo' }));
    });
    const { result } = renderHook(() => useActivity());
    await waitFor(() => expect(calls).toStrictEqual(['chats:activity']));
    expect(result.current).toStrictEqual({ working: [], asking: [], approving: [], unread: [] });
  });

  test('[CHACTK-BUS-U03] everyone who shows the activity shares one read', async () => {
    const calls: string[] = [];
    window.verbo = bridgeOf(verboContracts, (channel) => {
      calls.push(channel);
      return Promise.resolve(ok({ working: [], asking: ['c2'], approving: [], unread: [] }));
    });
    const one = renderHook(() => useActivity());
    const other = renderHook(() => useActivity());
    await waitFor(() => expect(other.result.current.asking).toStrictEqual(['c2']));
    expect(one.result.current.asking).toStrictEqual(['c2']);
    expect(calls).toStrictEqual(['chats:activity']);
  });
});
