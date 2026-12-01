import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useActivity } from './use-activity.hook';

describe('useActivity', () => {
  test('[CHACTK-BUS-U01] reads what the chats are doing on mount and again and again', async () => {
    const main: { answer: unknown } = {
      answer: ok({ working: ['c1'], asking: [], approving: [], unread: [] }),
    };
    const calls: string[] = [];
    window.verbo = bridgeOf(verboContracts, (channel) => {
      calls.push(channel);
      return Promise.resolve(main.answer);
    });
    const { result, unmount } = renderHook(() => useActivity(5));
    await waitFor(() =>
      expect(result.current).toStrictEqual({
        working: ['c1'],
        asking: [],
        approving: [],
        unread: [],
      }),
    );
    main.answer = ok({ working: [], asking: [], approving: [], unread: ['c1'] });
    await waitFor(() =>
      expect(result.current).toStrictEqual({
        working: [],
        asking: [],
        approving: [],
        unread: ['c1'],
      }),
    );
    expect(calls.every((channel) => channel === 'chats:activity')).toBe(true);
    // Sem desmontar, o relógio de 5 ms seguiria lendo depois que o DOM do teste já se foi.
    unmount();
  });

  test('[CHACTK-BUS-U02] a failed read keeps what there was (nothing, at first)', async () => {
    const calls: string[] = [];
    window.verbo = bridgeOf(verboContracts, (channel) => {
      calls.push(channel);
      return Promise.resolve(fail({ code: 'io-failed', message: 'sem processo' }));
    });
    const { result, unmount } = renderHook(() => useActivity(60_000));
    await waitFor(() => expect(calls).toStrictEqual(['chats:activity']));
    expect(result.current).toStrictEqual({ working: [], asking: [], approving: [], unread: [] });
    unmount();
  });
});
