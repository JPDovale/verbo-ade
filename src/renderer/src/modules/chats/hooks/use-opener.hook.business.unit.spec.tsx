import { renderHook } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { describe, expect, test } from 'vitest';
import { useOpener, type Target } from './use-opener.hook';

describe('useOpener', () => {
  test('[USERUN-BUS-U01] without a window saying how, a line of the chat opens nothing', () => {
    const { result } = renderHook(() => useOpener());
    expect(result.current.open).toBe(undefined);
  });

  test('[USERUN-BUS-U02] inside a window that says how, the lines ask it with what to open', () => {
    const asked: Target[] = [];
    const open = (target: Target): void => void asked.push(target);
    const provider = renderHook(() => useOpener()).result.current.Provider;
    function Wrapper({ children }: { readonly children: ReactNode }): ReactElement {
      const Opening = provider;
      return <Opening value={open}>{children}</Opening>;
    }
    const { result } = renderHook(() => useOpener(), { wrapper: Wrapper });
    result.current.open?.({ kind: 'test-run', id: 't-t1', project: '/loja' });
    result.current.open?.({ kind: 'sandbox', id: 'loja-1' });
    expect(asked).toStrictEqual([
      { kind: 'test-run', id: 't-t1', project: '/loja' },
      { kind: 'sandbox', id: 'loja-1' },
    ]);
  });
});
