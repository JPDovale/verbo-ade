import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import { useOutput } from './use-output.hook';

describe('useOutput', () => {
  test('[HOUTP-BUS-U01] writes what is new of the application output, redrawing when it restarts', async () => {
    const texts = ['a\n', 'a\n', 'a\nb\n', 'novo\n'];
    const reads = { count: 0 };
    window.verbo = bridgeOf(verboContracts, () => {
      reads.count += 1;
      return Promise.resolve(ok({ text: texts[reads.count - 1] ?? 'novo\n' }));
    });
    const written: string[] = [];
    const { result } = renderHook(() => useOutput({ sandbox: 'loja' }, 5));
    const off = result.current({
      write: (data) => written.push(data),
      reset: () => written.push('reset'),
    });
    await waitFor(() => expect(written).toStrictEqual(['a\r\n', 'b\r\n', 'reset', 'novo\r\n']));
    off();
  });

  test('[HOUTP-BUS-U02] asks for the colored output, and goes on from where it was when only the start is dropped', async () => {
    const kept = 'x'.repeat(400);
    const texts = [`começo\n${kept}`, `${kept}fim\n`];
    const inputs: unknown[] = [];
    window.verbo = bridgeOf(verboContracts, (_channel, input) => {
      inputs.push(input);
      return Promise.resolve(ok({ text: texts[inputs.length - 1] ?? `${kept}fim\n` }));
    });
    const written: string[] = [];
    const { result } = renderHook(() => useOutput({ sandbox: 'loja' }, 5));
    const off = result.current({
      write: (data) => written.push(data),
      reset: () => written.push('reset'),
    });
    await waitFor(() => expect(written).toStrictEqual([`começo\r\n${kept}`, 'fim\r\n']));
    off();
    expect(inputs[0]).toStrictEqual({ id: 'loja', colored: true });
  });
});
