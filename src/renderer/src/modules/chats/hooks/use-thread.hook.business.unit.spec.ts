import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { chatsEvents } from '../../../../../shared/contracts/chats.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { ok } from '../../../../../shared/kernel/result';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import { useThread } from './use-thread.hook';

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

const person: Chat = {
  id: 'pessoa',
  subject: { kind: 'agent', slug: 'polaris' },
  title: 'Entregar',
  runtime: {
    provider: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'high',
    permissionMode: 'default',
    allowedTools: [],
    disallowedTools: [],
  },
  createdAt: '2026-11-26T10:00:00.000Z',
};
const maker: Chat = { ...person, id: 'autor', parent: 'pessoa' };
const pending = {
  id: 'ask-1',
  ask: { kind: 'permission', tool: 'Bash', input: 'ls' },
} as const;
const history = {
  chat: maker,
  from: 0,
  events: [],
  connection: null,
  running: true,
  partial: null,
  pending,
};
const chats = [person, maker];
const activity = { working: [], asking: ['autor'], approving: ['autor'], unread: ['autor'] };

function mainAnswering(): Call[] {
  const calls: Call[] = [];
  const answers: Record<string, unknown> = {
    'chats:history': ok(history),
    'chats:seen': ok({ id: 'autor', seen: true }),
    'chats:answer': ok({ id: 'autor', answered: true }),
    'chats:stop': ok({ id: 'autor', stopped: true }),
  };
  window.verbo = bridgeOf(
    verboContracts,
    (channel, input) => {
      calls.push({ channel, input });
      return Promise.resolve(answers[channel]);
    },
    bus.subscribe,
  );
  return calls;
}

describe('useThread', () => {
  test('[USETHR-BUS-U01] reads the conversations of the delegated chats, marks them seen, and says what one of them is waiting for', async () => {
    const calls = mainAnswering();
    const { result, unmount } = renderHook(() => useThread('pessoa', chats, activity));
    await waitFor(() => expect(result.current.histories).toStrictEqual([history]));
    expect(result.current.members).toStrictEqual([maker]);
    expect(result.current.busy).toBe(true);
    expect(result.current.asking).toStrictEqual({ chat: maker, pending });
    expect(calls).toStrictEqual([
      { channel: 'chats:history', input: { id: 'autor' } },
      { channel: 'chats:seen', input: { id: 'autor' } },
    ]);
    unmount();
  });

  test('[USETHR-BUS-U02] answers and stops one of them, reading it again', async () => {
    const calls = mainAnswering();
    const quiet = { working: [], asking: [], approving: [], unread: [] };
    const { result, unmount } = renderHook(() => useThread('pessoa', chats, quiet));
    await waitFor(() => expect(result.current.histories).toStrictEqual([history]));
    const decision = { kind: 'permission', decision: 'allow' } as const;
    await act(() => result.current.answer('autor', 'ask-1', decision));
    await act(() => result.current.stop('autor'));
    expect(calls).toStrictEqual([
      { channel: 'chats:history', input: { id: 'autor' } },
      { channel: 'chats:answer', input: { id: 'autor', ask: 'ask-1', answer: decision } },
      { channel: 'chats:history', input: { id: 'autor', after: 0 } },
      { channel: 'chats:stop', input: { id: 'autor' } },
      { channel: 'chats:history', input: { id: 'autor', after: 0 } },
    ]);
    unmount();
  });

  test('[USETHR-BUS-U03] with no chat open there is nobody to read', () => {
    const calls = mainAnswering();
    const { result } = renderHook(() => useThread(undefined, chats, activity));
    expect(result.current.members).toStrictEqual([]);
    expect(result.current.asking).toBe(null);
    expect(result.current.busy).toBe(false);
    expect(calls).toStrictEqual([]);
  });

  test('[USETHR-BUS-U90] for a delegated chat, also reads who asked for the task, without counting it as busy or asking', async () => {
    const calls = mainAnswering();
    const quiet = { working: [], asking: [], approving: [], unread: [] };
    const { result, unmount } = renderHook(() => useThread('autor', chats, quiet));
    await waitFor(() => expect(result.current.caller).toStrictEqual(history));
    expect(result.current.members).toStrictEqual([]);
    expect(result.current.busy).toBe(false);
    expect(result.current.asking).toBe(null);
    expect(calls).toStrictEqual([{ channel: 'chats:history', input: { id: 'pessoa' } }]);
    unmount();
  });

  test('[USETHR-BUS-U91] delegated chats are only marked seen while the person watches the conversation', async () => {
    const calls = mainAnswering();
    const { result, rerender, unmount } = renderHook(
      (props: { watching: boolean }) =>
        useThread('pessoa', chats, activity, { watching: props.watching }),
      { initialProps: { watching: false } },
    );
    await waitFor(() => expect(result.current.histories).toStrictEqual([history]));
    expect(calls).toStrictEqual([{ channel: 'chats:history', input: { id: 'autor' } }]);
    rerender({ watching: true });
    await waitFor(() =>
      expect(calls).toStrictEqual([
        { channel: 'chats:history', input: { id: 'autor' } },
        { channel: 'chats:seen', input: { id: 'autor' } },
      ]),
    );
    unmount();
  });

  test('[USETHR-BUS-U04] subagents are apart from the delegated chats: read only to know whether they work or wait, their conversations do not join', async () => {
    const calls = mainAnswering();
    const helper: Chat = {
      id: 'parte',
      title: 'testes',
      runtime: person.runtime,
      createdAt: '2026-11-26T10:05:00.000Z',
      subagent: { caller: 'pessoa', label: 'testes' },
    };
    const { result, unmount } = renderHook(() => useThread('pessoa', [...chats, helper], activity));
    await waitFor(() =>
      expect(calls).toStrictEqual([
        { channel: 'chats:history', input: { id: 'autor' } },
        { channel: 'chats:history', input: { id: 'parte' } },
        { channel: 'chats:seen', input: { id: 'autor' } },
      ]),
    );
    await waitFor(() => expect(result.current.histories).toStrictEqual([history]));
    expect(result.current.members).toStrictEqual([maker]);
    expect(result.current.helpers).toStrictEqual([helper]);
    unmount();
  });

  test('[USETHR-BUS-U05] a delegated chat is read again from its cursor when the server records an event in it', async () => {
    const calls = mainAnswering();
    const quiet = { working: [], asking: [], approving: [], unread: [] };
    const { result } = renderHook(() => useThread('pessoa', chats, quiet));
    await waitFor(() => expect(result.current.histories).toStrictEqual([history]));
    act(() => bus.emit(chatsEvents.recorded.channel, { id: 'autor' }));
    await waitFor(() =>
      expect(calls).toStrictEqual([
        { channel: 'chats:history', input: { id: 'autor' } },
        { channel: 'chats:history', input: { id: 'autor', after: 0 } },
      ]),
    );
  });
});
