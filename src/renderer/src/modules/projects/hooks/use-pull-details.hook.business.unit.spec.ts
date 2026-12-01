import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail } from '../../../../../shared/kernel/result';
import { usePullDetails } from './use-pull-details.hook';

describe('usePullDetails', () => {
  test('[USEP0-BUS-U01] reads only when asked, and each new ask waits for its own answer', async () => {
    const asked: unknown[] = [];
    window.verbo = bridgeOf(verboContracts, (channel, input) => {
      asked.push([channel, input]);
      return Promise.resolve(fail({ code: 'github-unavailable', message: 'Sem conta.' }));
    });
    const url = 'https://github.com/ana/loja/pull/7';
    const { result, rerender } = renderHook(({ ask }) => usePullDetails(url, ask), {
      initialProps: { ask: 0 },
    });
    expect(result.current).toStrictEqual({ status: 'loading' });
    expect(asked).toStrictEqual([]);
    rerender({ ask: 1 });
    await waitFor(() =>
      expect(result.current).toStrictEqual({ status: 'failed', message: 'Sem conta.' }),
    );
    rerender({ ask: 2 });
    expect(result.current).toStrictEqual({ status: 'loading' });
    await waitFor(() => expect(asked.length).toBe(2));
    expect(asked[0]).toStrictEqual(['metrics:pull', { url }]);
  });
});
