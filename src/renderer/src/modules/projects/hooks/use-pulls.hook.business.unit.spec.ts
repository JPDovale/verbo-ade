import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import { usePulls } from './use-pulls.hook';

describe('usePulls', () => {
  test('[USEPUL-BUS-U01] groups the pull request links by their own chat', async () => {
    const first = {
      chat: 'leader',
      project: '/loja',
      url: 'https://github.com/ana/loja/pull/1',
      openedByAgent: true,
      verdict: 'open',
      events: [],
    };
    const second = { ...first, chat: 'delegate', url: 'https://github.com/ana/loja/pull/2' };
    window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok({ pulls: [first, second] })));
    const { result, unmount } = renderHook(() => usePulls(true));
    await waitFor(() =>
      expect([...result.current]).toStrictEqual([
        ['leader', [first]],
        ['delegate', [second]],
      ]),
    );
    unmount();
  });
});
