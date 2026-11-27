import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useActivity } from './use-activity.hook';

describe('useActivity', () => {
  test('[CHACTK-BUS-U01] reads what the chats are doing on mount and again and again', async () => {
    const main: { answer: unknown } = { answer: ok({ working: ['c1'], asking: [], unread: [] }) };
    const calls: string[] = [];
    window.imago = bridgeOf(imagoContracts, (channel) => {
      calls.push(channel);
      return Promise.resolve(main.answer);
    });
    const { result } = renderHook(() => useActivity(5));
    await waitFor(() =>
      expect(result.current).toStrictEqual({ working: ['c1'], asking: [], unread: [] }),
    );
    main.answer = ok({ working: [], asking: [], unread: ['c1'] });
    await waitFor(() =>
      expect(result.current).toStrictEqual({ working: [], asking: [], unread: ['c1'] }),
    );
    expect(calls.every((channel) => channel === 'chats:activity')).toBe(true);
  });

  test('[CHACTK-BUS-U02] a failed read keeps what there was (nothing, at first)', async () => {
    const calls: string[] = [];
    window.imago = bridgeOf(imagoContracts, (channel) => {
      calls.push(channel);
      return Promise.resolve(fail({ code: 'io-failed', message: 'sem processo' }));
    });
    const { result } = renderHook(() => useActivity(60_000));
    await waitFor(() => expect(calls).toStrictEqual(['chats:activity']));
    expect(result.current).toStrictEqual({ working: [], asking: [], unread: [] });
  });
});
