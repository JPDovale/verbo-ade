import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useStatus } from './use-status.hook';

const runtime = {
  provider: 'codex',
  model: 'gpt-6.2-sol',
  reasoningEffort: 'high',
  approvalPolicy: 'on-request',
  sandbox: 'workspace-write',
} as const;
const person = {
  id: 'pessoa',
  title: 'Pessoa',
  runtime,
  createdAt: '2026-11-26T10:00:00.000Z',
  subject: { kind: 'agent', slug: 'vega' },
} as const;
const maker = { ...person, id: 'autor', title: 'Autor', parent: 'pessoa' };
const quiet = { id: 'quieto', title: 'Quieto', runtime, createdAt: '2026-11-26T10:00:00.000Z' };
const idle = { working: [], asking: [], approving: [], unread: [] };

describe('useStatus', () => {
  test('[USESTA-BUS-U01] a conversation takes the most calling state of its own and of the chats it delegated', () => {
    const chats = [person, maker, quiet];
    const asking = renderHook(() =>
      useStatus({ ...idle, working: ['pessoa'], asking: ['autor'] }, chats),
    ).result.current;
    const done = renderHook(() => useStatus({ ...idle, unread: ['autor'] }, chats)).result.current;
    expect(asking(person)).toBe('question');
    expect(asking(quiet)).toBe('read');
    expect(done(person)).toBe('unread');
    expect(
      renderHook(() => useStatus(idle, chats)).result.current({
        ...quiet,
        abandonedAt: '2026-11-27T00:00:00.000Z',
      }),
    ).toBe('abandoned');
  });

  test('[USESTA-BUS-U02] a conversation whose iteration task was concluded says so, unless something calls the person', () => {
    const concluded = { ...quiet, concludedAt: '2026-11-27T00:00:00.000Z' };
    const chats = [concluded];
    expect(renderHook(() => useStatus(idle, chats)).result.current(concluded)).toBe('concluded');
    expect(
      renderHook(() => useStatus({ ...idle, working: ['quieto'] }, chats)).result.current(
        concluded,
      ),
    ).toBe('working');
  });
});
