import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { chatsEvents } from '../../../../../shared/contracts/chats.contract';
import { hostEvents } from '../../../../../shared/contracts/host.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import { useLibrary } from './use-library.hook';

afterEach(cleanup);

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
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

/** A ponte com o servidor que responde cada chamada só quando a spec manda (pela ordem delas). */
function mainDeferring(): {
  readonly calls: string[];
  readonly answer: (index: number, value: unknown) => void;
} {
  const calls: string[] = [];
  const replies: ((value: unknown) => void)[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (channel) => {
      calls.push(channel);
      return new Promise((resolve) => {
        replies.push(resolve);
      });
    },
    bus.subscribe,
  );
  return { calls, answer: (index, value) => replies[index]?.(value) };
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
const offline = { code: 'server-offline', message: 'O servidor do Verbo não está respondendo.' };
/** O que a conexão recusada devolve a cada chamada: a recusa do servidor, com o código dela. */
const linkRefused = { code: 'protocol-mismatch', message: 'O servidor fala o protocolo 1-1.' };
/** O que a conexão devolve depois de desistir de esperar o servidor. */
const unreachable = {
  code: 'server-unreachable',
  message: 'O servidor do Verbo não está respondendo.',
};
const list = { channel: 'chats:list', input: {} } as const;
/** Uma conversa com um agente (que lidera a tarefa), com a última mensagem às 11h. */
const lead: Chat = {
  ...hello,
  id: 'lider',
  subject: { kind: 'agent', slug: 'revisor' },
  lastAt: '2026-11-26T11:00:00.000Z',
};
/** O chat que ela delegou, sem mensagem ainda. */
const member: Chat = { ...hello, id: 'membro', parent: 'lider' };
/** A recusa do servidor: a tarefa ainda trabalha. */
const busy = { code: 'busy', message: 'A tarefa ainda está trabalhando.' };
/** O instante que o servidor grava ao arquivar. */
const ARCHIVED_AT = '2026-11-26T12:00:00.000Z';

describe('useLibrary (chats)', () => {
  test('[CHLSTK-BUS-U01] starts loading, then lists the chats', async () => {
    const calls = mainAnswering({
      'chats:list': ok({ chats: [hello], invalid: [] }),
    });
    const { result } = renderHook(() => useLibrary());
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        chats: [hello],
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
      'chats:list': ok({ chats: [], invalid: [] }),
      'chats:create': ok(hello),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(calls).toHaveLength(1));
    answers['chats:list'] = ok({ chats: [hello], invalid: [] });
    expect(
      await act(() =>
        result.current.create({ connection: 'claude-code-pessoal', runtime: hello.runtime }),
      ),
    ).toStrictEqual(ok(hello));
    expect(result.current.state).toStrictEqual({ status: 'ready', chats: [hello] });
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
      'chats:list': ok({ chats: [hello], invalid: [] }),
      'chats:remove': ok({ id: 'ola-mundo' }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(calls).toHaveLength(1));
    answers['chats:list'] = ok({ chats: [], invalid: [] });
    await act(() => result.current.remove('ola-mundo'));
    expect(result.current.state).toStrictEqual({ status: 'ready', chats: [] });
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
      'chats:list': ok({ chats: [], invalid: [] }),
      'chats:call': ok(called),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(calls).toHaveLength(1));
    answers['chats:list'] = ok({ chats: [called], invalid: [] });
    expect(
      await act(() => result.current.create({ subject: { kind: 'agent', slug: 'revisor' } })),
    ).toStrictEqual(ok(called));
    expect(calls).toStrictEqual([
      list,
      { channel: 'chats:call', input: { subject: { kind: 'agent', slug: 'revisor' } } },
      list,
    ]);
  });
  test('[CHLSTK-BUS-U06] the list is read again when the server says a chat changed (a delegated agent, a branch, a title shows up mid-turn)', async () => {
    const answers: Record<string, unknown> = {
      'chats:list': ok({ chats: [], invalid: [] }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(result.current.state).toStrictEqual({ status: 'ready', chats: [] }));
    answers['chats:list'] = ok({ chats: [hello], invalid: [] });
    act(() => bus.emit(chatsEvents.changed.channel, { id: hello.id }));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        chats: [hello],
      }),
    );
    expect(calls).toStrictEqual([list, list]);
  });

  test('[CHLSTK-BUS-U07] without the server the list stays loading, and the connection coming back reads it again', async () => {
    const main = mainDeferring();
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(main.calls).toStrictEqual(['chats:list']));
    act(() => main.answer(0, fail(offline)));
    act(() => bus.emit(hostEvents.restored.channel, {}));
    await waitFor(() => expect(main.calls).toStrictEqual(['chats:list', 'chats:list']));
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    act(() => main.answer(1, ok({ chats: [hello], invalid: [] })));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', chats: [hello] }),
    );
  });

  test('[CHLSTK-BUS-U08] a read failing without the server after the connection came back ends with the read after it', async () => {
    const main = mainDeferring();
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(main.calls).toStrictEqual(['chats:list']));
    act(() => bus.emit(hostEvents.restored.channel, {}));
    act(() => main.answer(0, fail(offline)));
    await waitFor(() => expect(main.calls).toStrictEqual(['chats:list', 'chats:list']));
    act(() => main.answer(1, ok({ chats: [hello], invalid: [] })));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', chats: [hello] }),
    );
  });

  test('[CHLSTK-BUS-U09] once listed, losing the server keeps the list, and another failure is the failed state', async () => {
    const answers: Record<string, unknown> = {
      'chats:list': ok({ chats: [hello], invalid: [] }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useLibrary());
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', chats: [hello] }),
    );
    answers['chats:list'] = fail(offline);
    await act(() => result.current.reload());
    expect(result.current.state).toStrictEqual({ status: 'ready', chats: [hello] });
    answers['chats:list'] = fail(linkRefused);
    act(() => bus.emit(hostEvents.restored.channel, {}));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: linkRefused }),
    );
    expect(calls).toStrictEqual([list, list, list]);
  });

  test('[CHLSTK-BUS-U10] a server that does not come back: the connection giving up reads the list again and shows its error, not loading', async () => {
    const answers: Record<string, unknown> = { 'chats:list': fail(offline) };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(calls).toStrictEqual([list]));
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    answers['chats:list'] = fail(unreachable);
    act(() => bus.emit(hostEvents.unreachable.channel, {}));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: unreachable }),
    );
    expect(calls).toStrictEqual([list, list]);
  });

  test('[CHLSTK-BUS-U11] archiving takes the chat and the ones it delegated out of the list before the server answers (marked at their last message), and the answer keeps them out', async () => {
    const main = mainDeferring();
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(main.calls).toStrictEqual(['chats:list']));
    act(() => main.answer(0, ok({ chats: [lead, member, hello], invalid: [] })));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        chats: [lead, member, hello],
      }),
    );
    const { done } = await act(() => ({ done: result.current.archive('lider', true) }));
    expect(result.current.state).toStrictEqual({
      status: 'ready',
      chats: [
        { ...lead, archivedAt: '2026-11-26T11:00:00.000Z' },
        { ...member, archivedAt: '2026-11-26T10:00:00.000Z' },
        hello,
      ],
    });
    expect(main.calls).toStrictEqual(['chats:list', 'chats:archive']);
    act(() => main.answer(1, ok({ id: 'lider', archived: true })));
    await waitFor(() =>
      expect(main.calls).toStrictEqual(['chats:list', 'chats:archive', 'chats:list']),
    );
    const archived = [
      { ...lead, archivedAt: ARCHIVED_AT },
      { ...member, archivedAt: ARCHIVED_AT },
      hello,
    ];
    act(() => main.answer(2, ok({ chats: archived, invalid: [] })));
    expect(await done).toBe(undefined);
    expect(result.current.state).toStrictEqual({ status: 'ready', chats: archived });
  });

  test('[CHLSTK-BUS-U12] a refused archive puts back only the chats of the task, keeping what a read in the middle brought, and hands back the error', async () => {
    const main = mainDeferring();
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(main.calls).toStrictEqual(['chats:list']));
    act(() => main.answer(0, ok({ chats: [lead, member, hello], invalid: [] })));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        chats: [lead, member, hello],
      }),
    );
    const { done } = await act(() => ({ done: result.current.archive('lider', true) }));
    act(() => bus.emit(chatsEvents.changed.channel, { id: hello.id }));
    await waitFor(() =>
      expect(main.calls).toStrictEqual(['chats:list', 'chats:archive', 'chats:list']),
    );
    const renamed = { ...hello, title: 'Olá de novo' };
    act(() => main.answer(2, ok({ chats: [lead, member, renamed], invalid: [] })));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        chats: [
          { ...lead, archivedAt: '2026-11-26T11:00:00.000Z' },
          { ...member, archivedAt: '2026-11-26T10:00:00.000Z' },
          renamed,
        ],
      }),
    );
    act(() => main.answer(1, fail(busy)));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        chats: [lead, member, renamed],
      }),
    );
    await waitFor(() =>
      expect(main.calls).toStrictEqual(['chats:list', 'chats:archive', 'chats:list', 'chats:list']),
    );
    act(() => main.answer(3, ok({ chats: [lead, member, renamed], invalid: [] })));
    expect(await done).toStrictEqual(busy);
    expect(result.current.state).toStrictEqual({
      status: 'ready',
      chats: [lead, member, renamed],
    });
  });

  test('[CHLSTK-BUS-U13] a read that started before the archive and arrives after it does not bring the chat back', async () => {
    const main = mainDeferring();
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(main.calls).toStrictEqual(['chats:list']));
    act(() => main.answer(0, ok({ chats: [hello], invalid: [] })));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', chats: [hello] }),
    );
    act(() => bus.emit(chatsEvents.changed.channel, { id: hello.id }));
    await waitFor(() => expect(main.calls).toStrictEqual(['chats:list', 'chats:list']));
    const { done } = await act(() => ({ done: result.current.archive('ola-mundo', true) }));
    act(() => main.answer(1, ok({ chats: [hello], invalid: [] })));
    await waitFor(() =>
      expect(main.calls).toStrictEqual(['chats:list', 'chats:list', 'chats:archive']),
    );
    expect(result.current.state).toStrictEqual({
      status: 'ready',
      chats: [{ ...hello, archivedAt: '2026-11-26T10:00:00.000Z' }],
    });
    act(() => main.answer(2, ok({ id: 'ola-mundo', archived: true })));
    await waitFor(() =>
      expect(main.calls).toStrictEqual(['chats:list', 'chats:list', 'chats:archive', 'chats:list']),
    );
    act(() => main.answer(3, ok({ chats: [{ ...hello, archivedAt: ARCHIVED_AT }], invalid: [] })));
    expect(await done).toBe(undefined);
    expect(result.current.state).toStrictEqual({
      status: 'ready',
      chats: [{ ...hello, archivedAt: ARCHIVED_AT }],
    });
  });

  test('[CHLSTK-BUS-U14] unarchiving puts the chat back in the list before the server answers', async () => {
    const main = mainDeferring();
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(main.calls).toStrictEqual(['chats:list']));
    act(() => main.answer(0, ok({ chats: [{ ...hello, archivedAt: ARCHIVED_AT }], invalid: [] })));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        chats: [{ ...hello, archivedAt: ARCHIVED_AT }],
      }),
    );
    const { done } = await act(() => ({ done: result.current.archive('ola-mundo', false) }));
    expect(result.current.state).toStrictEqual({ status: 'ready', chats: [hello] });
    expect(main.calls).toStrictEqual(['chats:list', 'chats:archive']);
    act(() => main.answer(1, ok({ id: 'ola-mundo', archived: false })));
    await waitFor(() =>
      expect(main.calls).toStrictEqual(['chats:list', 'chats:archive', 'chats:list']),
    );
    act(() => main.answer(2, ok({ chats: [hello], invalid: [] })));
    expect(await done).toBe(undefined);
    expect(result.current.state).toStrictEqual({ status: 'ready', chats: [hello] });
  });

  test('[CHLSTK-BUS-U15] removing takes the chat out of the list before the server answers; one the server did not remove comes back on the next read', async () => {
    const main = mainDeferring();
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(main.calls).toStrictEqual(['chats:list']));
    act(() => main.answer(0, ok({ chats: [lead, hello], invalid: [] })));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', chats: [lead, hello] }),
    );
    const { done } = await act(() => ({ done: result.current.remove('ola-mundo') }));
    expect(result.current.state).toStrictEqual({ status: 'ready', chats: [lead] });
    expect(main.calls).toStrictEqual(['chats:list', 'chats:remove']);
    act(() => main.answer(1, fail(refused)));
    await waitFor(() =>
      expect(main.calls).toStrictEqual(['chats:list', 'chats:remove', 'chats:list']),
    );
    act(() => main.answer(2, ok({ chats: [lead, hello], invalid: [] })));
    expect(await done).toBe(undefined);
    expect(result.current.state).toStrictEqual({ status: 'ready', chats: [lead, hello] });
  });

  test('[CHLSTK-BUS-U16] archiving a chat the list does not have leaves the list as it is', async () => {
    const main = mainDeferring();
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(main.calls).toStrictEqual(['chats:list']));
    act(() => main.answer(0, ok({ chats: [hello], invalid: [] })));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', chats: [hello] }),
    );
    await act(() => ({ done: result.current.archive('sumido', true) }));
    expect(result.current.state).toStrictEqual({ status: 'ready', chats: [hello] });
    expect(main.calls).toStrictEqual(['chats:list', 'chats:archive']);
  });

  test('[CHLSTK-BUS-U17] removals asked together leave the list at once and go to the server one after the other, in the order asked', async () => {
    const main = mainDeferring();
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(main.calls).toStrictEqual(['chats:list']));
    act(() => main.answer(0, ok({ chats: [lead, member, hello], invalid: [] })));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        chats: [lead, member, hello],
      }),
    );
    const { done } = await act(() => ({
      done: Promise.all([result.current.remove('membro'), result.current.remove('lider')]),
    }));
    expect(result.current.state).toStrictEqual({ status: 'ready', chats: [hello] });
    expect(main.calls).toStrictEqual(['chats:list', 'chats:remove']);
    act(() => main.answer(1, ok({ id: 'membro' })));
    await waitFor(() =>
      expect(main.calls).toStrictEqual([
        'chats:list',
        'chats:remove',
        'chats:list',
        'chats:remove',
      ]),
    );
    act(() => main.answer(2, ok({ chats: [lead, hello], invalid: [] })));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', chats: [hello] }),
    );
    act(() => main.answer(3, ok({ id: 'lider' })));
    await waitFor(() =>
      expect(main.calls).toStrictEqual([
        'chats:list',
        'chats:remove',
        'chats:list',
        'chats:remove',
        'chats:list',
      ]),
    );
    act(() => main.answer(4, ok({ chats: [hello], invalid: [] })));
    expect(await done).toStrictEqual([undefined, undefined]);
    expect(result.current.state).toStrictEqual({ status: 'ready', chats: [hello] });
  });

  test('[CHLSTK-BUS-U18] a refused unarchive gives the chat back the archivedAt it had and hands back the error', async () => {
    const main = mainDeferring();
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(main.calls).toStrictEqual(['chats:list']));
    const archived = { ...hello, archivedAt: ARCHIVED_AT };
    act(() => main.answer(0, ok({ chats: [archived], invalid: [] })));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', chats: [archived] }),
    );
    const { done } = await act(() => ({ done: result.current.archive('ola-mundo', false) }));
    expect(result.current.state).toStrictEqual({ status: 'ready', chats: [hello] });
    act(() => main.answer(1, fail(refused)));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', chats: [archived] }),
    );
    await waitFor(() =>
      expect(main.calls).toStrictEqual(['chats:list', 'chats:archive', 'chats:list']),
    );
    act(() => main.answer(2, ok({ chats: [archived], invalid: [] })));
    expect(await done).toStrictEqual(refused);
    expect(result.current.state).toStrictEqual({ status: 'ready', chats: [archived] });
  });

  test('[CHLSTK-BUS-U19] a refusal that arrives after the window that asked has closed puts the chat back in the list as it is now, with what a read brought in the meantime', async () => {
    const main = mainDeferring();
    const shelf = renderHook(() => useLibrary());
    const panel = renderHook(() => useLibrary());
    await waitFor(() => expect(main.calls).toStrictEqual(['chats:list']));
    act(() => main.answer(0, ok({ chats: [hello], invalid: [] })));
    await waitFor(() =>
      expect(shelf.result.current.state).toStrictEqual({ status: 'ready', chats: [hello] }),
    );
    const { done } = await act(() => ({ done: panel.result.current.archive('ola-mundo', true) }));
    panel.unmount();
    act(() => bus.emit(chatsEvents.changed.channel, { id: hello.id }));
    await waitFor(() =>
      expect(main.calls).toStrictEqual(['chats:list', 'chats:archive', 'chats:list']),
    );
    const renamed = { ...hello, title: 'Olá de novo' };
    act(() => main.answer(2, ok({ chats: [renamed], invalid: [] })));
    await waitFor(() =>
      expect(shelf.result.current.state).toStrictEqual({
        status: 'ready',
        chats: [{ ...renamed, archivedAt: '2026-11-26T10:00:00.000Z' }],
      }),
    );
    act(() => main.answer(1, fail(busy)));
    await waitFor(() =>
      expect(main.calls).toStrictEqual(['chats:list', 'chats:archive', 'chats:list', 'chats:list']),
    );
    expect(shelf.result.current.state).toStrictEqual({ status: 'ready', chats: [renamed] });
    act(() => main.answer(3, ok({ chats: [renamed], invalid: [] })));
    expect(await done).toStrictEqual(busy);
  });
});
