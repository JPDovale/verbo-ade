import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useSessions } from './use-sessions.hook';

const one = { id: 'term-t1', sandbox: 'loja', number: 1, exited: false };
const two = { ...one, id: 'term-t2', number: 2 };

describe('useSessions', () => {
  test('[HSESS-BUS-U01] lists the terminals of the sandbox, opens another and closes one', async () => {
    const calls: unknown[] = [];
    const answers: Record<string, unknown> = {
      'terminals:list': ok({ terminals: [one] }),
      'terminals:open': ok(two),
      'terminals:close': ok({ id: 'term-t1' }),
    };
    window.verbo = bridgeOf(verboContracts, (channel, input) => {
      calls.push([channel, input]);
      return Promise.resolve(answers[channel]);
    });
    const { result } = renderHook(() => useSessions('loja'));
    await waitFor(() => expect(result.current.list).toStrictEqual([one]));
    await act(async () => expect(await result.current.open()).toStrictEqual(two));
    expect(result.current.list).toStrictEqual([one, two]);
    await act(() => result.current.close('term-t1'));
    expect(result.current.list).toStrictEqual([two]);
    expect(calls).toStrictEqual([
      ['terminals:list', { sandbox: 'loja' }],
      ['terminals:open', { sandbox: 'loja', cols: 80, rows: 24 }],
      ['terminals:close', { id: 'term-t1' }],
    ]);
  });

  test('[HSESS-BUS-U02] says why it could not list or open', async () => {
    window.verbo = bridgeOf(verboContracts, () =>
      Promise.resolve(fail({ code: 'spawn-failed', message: 'sem shell' })),
    );
    const { result } = renderHook(() => useSessions('loja'));
    await waitFor(() => expect(result.current.failed).toBe('sem shell'));
    await act(async () => expect(await result.current.open()).toBe(undefined));
  });
});
