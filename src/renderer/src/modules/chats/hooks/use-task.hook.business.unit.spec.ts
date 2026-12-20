import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import { useLibrary, type Library } from './use-library.hook';
import type { chatsContract } from '../../../../../shared/contracts/chats.contract';
import type { OutputOf } from '../../../../../shared/kernel/contract';
import { useTask } from './use-task.hook';

/** A situação de um chat, como o servidor a dá. */
type ChatStatus = OutputOf<typeof chatsContract.statuses>['chats'][number];

const runtime = {
  provider: 'codex',
  model: 'gpt-6.2-sol',
  reasoningEffort: 'high',
  approvalPolicy: 'on-request',
  sandbox: 'workspace-write',
} as const;
const lead: Chat = { id: 'lider', title: 'Líder', runtime, createdAt: '2026-11-26T10:00:00.000Z' };
const first: Chat = { ...lead, id: 'um', parent: 'lider' };
const second: Chat = { ...lead, id: 'dois', parent: 'lider' };
/** O estado que o servidor deu às conversas: paradas, vistas e arquiváveis. */
const idle = (chat: Chat): ChatStatus => ({
  id: chat.id,
  status: 'read',
  busy: false,
  blocked: null,
  lastAt: chat.createdAt,
});
/** Fechar abas que ninguém olha. */
const closeChats = (): void => undefined;

/** Uma mudança que deu certo (nenhum erro). */
const DONE: Promise<undefined> = Promise.resolve(void 0);

/** O servidor recusa: a tarefa ainda trabalha. */
const REFUSED: Promise<AppError | undefined> = Promise.resolve({
  code: 'busy',
  message: 'A tarefa ainda está trabalhando.',
});

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/**
 * A ponte de verdade, com o servidor que responde cada chamada só quando a spec manda (pela ordem
 * delas), anotando cada uma.
 */
function mainDeferring(): {
  readonly calls: Call[];
  readonly answer: (index: number, value: unknown) => void;
} {
  const calls: Call[] = [];
  const replies: ((value: unknown) => void)[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return new Promise((resolve) => {
      replies.push(resolve);
    });
  });
  return { calls, answer: (index, value) => replies[index]?.(value) };
}

/** A leitura da lista e o apagar de um chat, como a ponte os chama. */
const LIST: Call = { channel: 'chats:list', input: {} };
const removal = (id: string): Call => ({ channel: 'chats:remove', input: { id } });

/** A lista de chats de mentira, anotando o que foi pedido; arquivar responde `archived`. */
function libraryOf(calls: string[], archived: Promise<AppError | undefined> = DONE): Library {
  return {
    state: { status: 'ready', chats: [lead, first, second] },
    reload: () => Promise.resolve(),
    create: () => Promise.resolve(fail({ code: 'x', message: 'x' })),
    remove: (id) => {
      calls.push(`remove:${id}`);
      return Promise.resolve();
    },
    archive: (id, asked) => {
      calls.push(`archive:${id}:${String(asked)}`);
      return archived;
    },
  };
}

/** Todos trabalhando. */
function working(chat: Chat): ChatStatus {
  return { ...idle(chat), status: 'working', busy: true, blocked: 'busy' };
}

describe('useTask', () => {
  test('[USETSK-BUS-U02] a task working in any of its chats says why it cannot be archived; a quiet one can', () => {
    document.documentElement.lang = 'en';
    const library = libraryOf([]);
    const quiet = renderHook(() => useTask({ statusOf: idle, library, closeChats })).result.current;
    const busy = renderHook(() => useTask({ statusOf: working, library, closeChats })).result
      .current;
    expect([busy(lead, [second]).blocked, busy(lead, [second]).busy]).toStrictEqual([
      'Still working: wait or stop it before archiving',
      true,
    ]);
    expect([quiet(lead, [first]).blocked, quiet(lead, [first]).busy]).toStrictEqual([
      undefined,
      false,
    ]);
  });

  test('[USETSK-BUS-U03] archiving closes the tabs of the whole task; deleting closes them and deletes the delegated chats first, newest first', async () => {
    const calls: string[] = [];
    const taskOf = renderHook(() =>
      useTask({
        statusOf: idle,
        library: libraryOf(calls),
        closeChats: (ids) => calls.push(`close:${ids.join(',')}`),
      }),
    ).result.current;
    const task = taskOf(lead, [first, second]);
    task.onArchive(true);
    await waitFor(() => expect(calls.length).toBe(2));
    task.onRemove();
    await waitFor(() => expect(calls.length).toBe(6));
    expect(calls).toStrictEqual([
      'archive:lider:true',
      'close:lider,um,dois',
      'close:lider,um,dois',
      'remove:dois',
      'remove:um',
      'remove:lider',
    ]);
    expect(task.archived).toBe(false);
  });

  test('[USETSK-BUS-U04] an archive the server refuses closes no tab', async () => {
    const calls: string[] = [];
    const taskOf = renderHook(() =>
      useTask({
        statusOf: idle,
        library: libraryOf(calls, REFUSED),
        closeChats: (ids) => calls.push(`close:${ids.join(',')}`),
      }),
    ).result.current;
    taskOf(lead, [first, second]).onArchive(true);
    await REFUSED;
    expect(calls).toStrictEqual(['archive:lider:true']);
  });

  test('[USETSK-BUS-U05] deleting takes the whole task out of the list before the first answer, and the server deletes the delegated chats first, newest first, one after the other', async () => {
    const main = mainDeferring();
    const closed: string[] = [];
    const close = (ids: readonly string[]): number => closed.push(ids.join(','));
    const { result } = renderHook(() => {
      const library = useLibrary();
      return { library, taskOf: useTask({ statusOf: idle, library, closeChats: close }) };
    });
    await waitFor(() => expect(main.calls.length).toBe(1));
    act(() => main.answer(0, ok({ chats: [lead, first, second], invalid: [] })));
    await waitFor(() =>
      expect(result.current.library.state).toStrictEqual({
        status: 'ready',
        chats: [lead, first, second],
      }),
    );
    await act(() => result.current.taskOf(lead, [first, second]).onRemove());
    expect(result.current.library.state).toStrictEqual({ status: 'ready', chats: [] });
    expect(closed).toStrictEqual(['lider,um,dois']);
    expect(main.calls).toStrictEqual([LIST, removal('dois')]);
    await act(() => main.answer(1, ok({ id: 'dois' })));
    expect(main.calls).toStrictEqual([LIST, removal('dois'), LIST, removal('um')]);
    await act(() => main.answer(2, ok({ chats: [lead, first], invalid: [] })));
    expect(result.current.library.state).toStrictEqual({ status: 'ready', chats: [] });
    await act(() => main.answer(3, ok({ id: 'um' })));
    await act(() => main.answer(4, ok({ chats: [lead], invalid: [] })));
    await act(() => main.answer(5, ok({ id: 'lider' })));
    await act(() => main.answer(6, ok({ chats: [], invalid: [] })));
    expect(main.calls).toStrictEqual([
      LIST,
      removal('dois'),
      LIST,
      removal('um'),
      LIST,
      removal('lider'),
      LIST,
    ]);
    expect(result.current.library.state).toStrictEqual({ status: 'ready', chats: [] });
  });
});
