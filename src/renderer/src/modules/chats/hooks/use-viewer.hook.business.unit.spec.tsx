import { renderHook } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { describe, expect, test } from 'vitest';
import { useViewer } from './use-viewer.hook';

describe('useViewer', () => {
  test('[USEVIE-BUS-U01] without a conversation saying how, a picture does not open', () => {
    const { result } = renderHook(() => useViewer());
    expect(result.current.open).toBe(undefined);
  });

  test('[USEVIE-BUS-U02] inside a conversation that says how, the pictures ask it', () => {
    const asked: string[] = [];
    const open = (chat: string, path: string): void => void asked.push(`${chat}/${path}`);
    const provider = renderHook(() => useViewer()).result.current.Provider;
    function Wrapper({ children }: { readonly children: ReactNode }): ReactElement {
      const Viewing = provider;
      return <Viewing value={open}>{children}</Viewing>;
    }
    const { result } = renderHook(() => useViewer(), { wrapper: Wrapper });
    result.current.open?.('ola', 'attachments/a.png');
    expect(asked).toStrictEqual(['ola/attachments/a.png']);
  });
});
