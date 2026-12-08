import { renderHook } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { describe, expect, test } from 'vitest';
import { useRunOpener, type RunPlace } from './use-run-opener.hook';

describe('useRunOpener', () => {
  test('[USERUN-BUS-U01] without a window saying how, an eval opens no run', () => {
    const { result } = renderHook(() => useRunOpener());
    expect(result.current.open).toBe(undefined);
  });

  test('[USERUN-BUS-U02] inside a window that says how, the evals ask it with the run, or without one', () => {
    const asked: string[] = [];
    const open = (run?: RunPlace): void =>
      void asked.push(run === undefined ? 'testes' : `${run.project}#${run.id}`);
    const provider = renderHook(() => useRunOpener()).result.current.Provider;
    function Wrapper({ children }: { readonly children: ReactNode }): ReactElement {
      const Opening = provider;
      return <Opening value={open}>{children}</Opening>;
    }
    const { result } = renderHook(() => useRunOpener(), { wrapper: Wrapper });
    result.current.open?.({ id: 't-t1', project: '/loja' });
    result.current.open?.();
    expect(asked).toStrictEqual(['/loja#t-t1', 'testes']);
  });
});
