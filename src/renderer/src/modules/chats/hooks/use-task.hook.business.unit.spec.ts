import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { fail } from '../../../../../shared/kernel/result';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { Library } from './use-library.hook';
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

/** A lista de chats de mentira, anotando o que foi pedido. */
function libraryOf(calls: string[]): Library {
  return {
    state: { status: 'ready', chats: [lead, first, second] },
    reload: () => Promise.resolve(),
    create: () => Promise.resolve(fail({ code: 'x', message: 'x' })),
    remove: (id) => {
      calls.push(`remove:${id}`);
      return Promise.resolve();
    },
    archive: (id, archived) => {
      calls.push(`archive:${id}:${String(archived)}`);
      return DONE;
    },
    abandon: (id, abandoned) => {
      calls.push(`abandon:${id}:${String(abandoned)}`);
      return DONE;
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
    task.onAbandon(true);
    task.onArchive(true);
    await waitFor(() => expect(calls.length).toBe(3));
    task.onRemove();
    await waitFor(() => expect(calls.length).toBe(7));
    expect(calls).toStrictEqual([
      'abandon:lider:true',
      'archive:lider:true',
      'close:lider,um,dois',
      'close:lider,um,dois',
      'remove:dois',
      'remove:um',
      'remove:lider',
    ]);
    expect(task.archived).toBe(false);
  });
});
