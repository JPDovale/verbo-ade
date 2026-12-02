import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { Activity } from './use-activity.hook';
import { useLibrary } from './use-library.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const hello: Chat = {
  id: 'ola-mundo',
  title: 'Olá',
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
const refused = { code: 'not-found', message: 'A conta codex-x não existe.' };
const list = { channel: 'chats:list', input: {} } as const;

describe('useLibrary (chats)', () => {
  test('[CHLSTK-BUS-U01] starts loading, then lists the chats', async () => {
    const calls = mainAnswering({
      'chats:list': ok({ chats: [hello], invalid: [], iterating: [] }),
    });
    const { result } = renderHook(() => useLibrary());
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        chats: [hello],
        iterating: [],
      }),
    );
    expect(calls).toStrictEqual([list]);
  });

  test('[CHLSTK-BUS-U02] a failed list becomes the failed state', async () => {
    mainAnswering({ 'chats:list': fail(refused) });
    const { result } = renderHook(() => useLibrary());
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: refused }),
    );
  });

  test('[CHLSTK-BUS-U03] create makes the chat in the account and lists again; a refusal hands back the error', async () => {
    const answers: Record<string, unknown> = {
      'chats:list': ok({ chats: [], invalid: [], iterating: [] }),
      'chats:create': ok(hello),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(calls).toHaveLength(1));
    answers['chats:list'] = ok({ chats: [hello], invalid: [], iterating: [] });
    expect(
      await act(() =>
        result.current.create({ connection: 'claude-code-pessoal', runtime: hello.runtime }),
      ),
    ).toStrictEqual(ok(hello));
    expect(result.current.state).toStrictEqual({ status: 'ready', chats: [hello], iterating: [] });
    answers['chats:create'] = fail(refused);
    expect(
      await act(() => result.current.create({ connection: 'codex-x', runtime: hello.runtime })),
    ).toStrictEqual(fail(refused));
    expect(calls).toStrictEqual([
      list,
      {
        channel: 'chats:create',
        input: { connection: 'claude-code-pessoal', runtime: hello.runtime },
      },
      list,
      { channel: 'chats:create', input: { connection: 'codex-x', runtime: hello.runtime } },
    ]);
  });

  test('[CHLSTK-BUS-U04] remove deletes by id and lists again; reload lists again', async () => {
    const answers: Record<string, unknown> = {
      'chats:list': ok({ chats: [hello], invalid: [], iterating: [] }),
      'chats:remove': ok({ id: 'ola-mundo' }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(calls).toHaveLength(1));
    answers['chats:list'] = ok({ chats: [], invalid: [], iterating: [] });
    await act(() => result.current.remove('ola-mundo'));
    expect(result.current.state).toStrictEqual({ status: 'ready', chats: [], iterating: [] });
    await act(() => result.current.reload());
    expect(calls).toStrictEqual([
      list,
      { channel: 'chats:remove', input: { id: 'ola-mundo' } },
      list,
      list,
    ]);
  });

  test('[CHLSTK-BUS-U05] a conversation with an agent or a room is called, not created, and lists again', async () => {
    const called = { ...hello, subject: { kind: 'agent' as const, slug: 'revisor' } };
    const answers: Record<string, unknown> = {
      'chats:list': ok({ chats: [], invalid: [], iterating: [] }),
      'chats:call': ok(called),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(calls).toHaveLength(1));
    answers['chats:list'] = ok({ chats: [called], invalid: [], iterating: [] });
    expect(
      await act(() => result.current.create({ subject: { kind: 'agent', slug: 'revisor' } })),
    ).toStrictEqual(ok(called));
    expect(calls).toStrictEqual([
      list,
      { channel: 'chats:call', input: { subject: { kind: 'agent', slug: 'revisor' } } },
      list,
    ]);
  });
  test('[CHLSTK-BUS-U06] with the activity, the list is read again whenever it changes (a delegated agent shows up)', async () => {
    const answers: Record<string, unknown> = {
      'chats:list': ok({ chats: [], invalid: [], iterating: [] }),
    };
    const calls = mainAnswering(answers);
    const idle: Activity = { working: [], asking: [], approving: [], unread: [] };
    const { result, rerender } = renderHook(({ activity }) => useLibrary(activity), {
      initialProps: { activity: idle },
    });
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', chats: [], iterating: [] }),
    );
    answers['chats:list'] = ok({ chats: [hello], invalid: [], iterating: [] });
    rerender({ activity: { ...idle, working: [hello.id] } });
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        chats: [hello],
        iterating: [],
      }),
    );
    expect(calls.length).toBe(3);
  });

  test('[CHLSTK-BUS-U07] while a chat works, the list is read again on its own (what changes mid-turn shows up)', async () => {
    const answers: Record<string, unknown> = {
      'chats:list': ok({ chats: [], invalid: [], iterating: [] }),
    };
    mainAnswering(answers);
    const busy: Activity = { working: ['outro'], asking: [], approving: [], unread: [] };
    const { result, unmount } = renderHook(() => useLibrary(busy, 20));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', chats: [], iterating: [] }),
    );
    answers['chats:list'] = ok({ chats: [hello], invalid: [], iterating: [] });
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        chats: [hello],
        iterating: [],
      }),
    );
    unmount();
  });

  test('[CHLSTK-BUS-U08] knows which chats iterate; concluding their task asks the server, lists again and hands back a refusal', async () => {
    const answers: Record<string, unknown> = {
      'chats:list': ok({ chats: [hello], invalid: [], iterating: ['ola-mundo'] }),
      'chats:conclude': ok({ id: 'ola-mundo', concluded: true }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useLibrary());
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        chats: [hello],
        iterating: ['ola-mundo'],
      }),
    );
    const concluded = { ...hello, concludedAt: '2026-11-27T00:00:00.000Z' };
    answers['chats:list'] = ok({ chats: [concluded], invalid: [], iterating: ['ola-mundo'] });
    expect(await act(() => result.current.conclude('ola-mundo', true))).toBe(undefined);
    expect(result.current.state).toStrictEqual({
      status: 'ready',
      chats: [concluded],
      iterating: ['ola-mundo'],
    });
    answers['chats:conclude'] = fail(refused);
    expect(await act(() => result.current.conclude('ola-mundo', false))).toStrictEqual(refused);
    expect(calls.filter((call) => call.channel === 'chats:conclude')).toStrictEqual([
      { channel: 'chats:conclude', input: { id: 'ola-mundo', concluded: true } },
      { channel: 'chats:conclude', input: { id: 'ola-mundo', concluded: false } },
    ]);
  });
});
