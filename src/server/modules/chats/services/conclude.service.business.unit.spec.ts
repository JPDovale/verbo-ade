import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { TurnsRepository } from '../repositories/turns.repository';
import { ConcludeService } from './conclude.service';

const CODEX = {
  provider: 'codex' as const,
  model: 'gpt-5.5',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};

const TASK = 'a'.repeat(32);
const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** A conversa `c1` da pessoa; `iterating`: se ela itera numa worktree. Guarda o que foi marcado. */
function world(iterating: boolean) {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-conclude-'));
  roots.push(dir);
  const transcripts = new TranscriptsRepository(new FsAdapter(dir));
  transcripts.save({
    id: 'c1',
    title: 'Oi',
    runtime: CODEX,
    createdAt: '2026-11-26T10:00:00.000Z',
  });
  const turns = new TurnsRepository();
  const marked: [string, boolean][] = [];
  const asked: string[] = [];
  const iterates = {
    execute: (chat: Chat) => {
      asked.push(chat.id);
      return iterating;
    },
  };
  const runs = {
    conclude: (chat: string, concluded: boolean) => {
      marked.push([chat, concluded]);
      return ok(TASK);
    },
  };
  const service = new ConcludeService(
    transcripts,
    turns,
    { runs, iterating: iterates },
    new FixedMock(),
  );
  return { transcripts, turns, marked, asked, service };
}

describe('ConcludeService', () => {
  test('[CHCNCS-BUS-U01] marks the iteration task as concluded in the metrics and on the chat; reopening clears both', () => {
    const { transcripts, marked, asked, service } = world(true);
    expect(service.execute('c1', true)).toStrictEqual({
      ok: true,
      value: { id: 'c1', concluded: true },
    });
    const read = transcripts.read('c1');
    expect(read.ok && read.value.concludedAt).toBe('2026-11-26T12:00:00.000Z');
    expect(service.execute('c1', false)).toStrictEqual({
      ok: true,
      value: { id: 'c1', concluded: false },
    });
    const reopened = transcripts.read('c1');
    expect(reopened.ok && reopened.value.concludedAt).toBe(undefined);
    expect(marked).toStrictEqual([
      ['c1', true],
      ['c1', false],
    ]);
    expect(asked).toStrictEqual(['c1', 'c1']);
  });

  test('[CHCNCS-BUS-U02] a chat that does not iterate has no task to conclude, and nothing is marked', () => {
    const { transcripts, marked, service } = world(false);
    expect(service.execute('c1', true)).toStrictEqual({
      ok: false,
      error: {
        code: 'not-iterating',
        message: 'Esta conversa não itera numa worktree: não há tarefa de iteração para concluir.',
      },
    });
    const read = transcripts.read('c1');
    expect(read.ok && read.value.concludedAt).toBe(undefined);
    expect(marked).toStrictEqual([]);
  });

  test('[CHCNCS-BUS-U03] a task still working is not concluded', () => {
    const { turns, marked, service } = world(true);
    turns.start('c1');
    expect(service.execute('c1', true)).toStrictEqual({
      ok: false,
      error: {
        code: 'busy',
        message: 'A tarefa ainda está trabalhando: espere ou interrompa antes de concluí-la.',
      },
    });
    expect(marked).toStrictEqual([]);
  });

  test('[CHCNCS-BUS-U04] a chat that does not exist is an error', () => {
    expect(world(true).service.execute('nada', true).ok).toBe(false);
  });
});
