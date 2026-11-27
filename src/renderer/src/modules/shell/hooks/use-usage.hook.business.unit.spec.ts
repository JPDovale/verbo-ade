import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useUsage } from './use-usage.hook';

const account = {
  connection: 'codex-assinatura',
  provider: 'codex',
  label: 'Assinatura',
  status: 'ok',
  windows: [],
} as const;

describe('useUsage', () => {
  test('[SHUSGH-BUS-U01] reads the usage on mount, and again on focus and when asked', async () => {
    const calls: string[] = [];
    window.verbo = bridgeOf(verboContracts, (channel) => {
      calls.push(channel);
      return Promise.resolve(ok({ accounts: [account] }));
    });
    const { result } = renderHook(() => useUsage());
    await waitFor(() => expect(result.current.accounts).toStrictEqual([account]));
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    act(() => result.current.refresh());
    expect(calls).toStrictEqual(['connections:usage', 'connections:usage', 'connections:usage']);
  });

  test('[SHUSGH-BUS-U02] a failed read keeps what there was (nothing, at first)', async () => {
    const calls: string[] = [];
    window.verbo = bridgeOf(verboContracts, (channel) => {
      calls.push(channel);
      return Promise.resolve(fail({ code: 'io-failed', message: 'sem permissão' }));
    });
    const { result } = renderHook(() => useUsage());
    await waitFor(() => expect(calls).toStrictEqual(['connections:usage']));
    expect(result.current.accounts).toStrictEqual([]);
  });
});
