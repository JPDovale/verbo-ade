import { renderHook } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { describe, expect, test } from 'vitest';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import { useHelpers, type Helpers } from './use-helpers.hook';

describe('useHelpers', () => {
  test('[USEHLP-BUS-U01] without a conversation saying how, a subagents call has nothing to find or open', () => {
    const { result } = renderHook(() => useHelpers());
    expect(result.current.helpers).toBe(undefined);
  });

  test('[USEHLP-BUS-U02] inside a conversation that says how, the call finds the chats, their state, and asks it to open one', () => {
    const opened: string[] = [];
    const helper: Chat = {
      id: 'parte',
      title: 'testes',
      runtime: {
        provider: 'claude-code',
        model: 'claude-opus-5-5',
        effort: 'high',
        permissionMode: 'default',
        allowedTools: [],
        disallowedTools: [],
      },
      createdAt: '2026-11-26T10:00:00.000Z',
      subagent: { caller: 'ola', label: 'testes' },
    };
    const given: Helpers = {
      chats: [helper],
      statusOf: () => 'working',
      open: (id) => void opened.push(id),
    };
    const provider = renderHook(() => useHelpers()).result.current.Provider;
    function Wrapper({ children }: { readonly children: ReactNode }): ReactElement {
      const Helping = provider;
      return <Helping value={given}>{children}</Helping>;
    }
    const { result } = renderHook(() => useHelpers(), { wrapper: Wrapper });
    result.current.helpers?.open('parte');
    expect(opened).toStrictEqual(['parte']);
    expect(result.current.helpers?.chats.map((chat) => chat.id)).toStrictEqual(['parte']);
    expect(result.current.helpers?.statusOf(helper)).toBe('working');
  });
});
