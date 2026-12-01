import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import type { PullView } from '../../../../shared/schemas/metrics.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { TurnsRepository } from '../repositories/turns.repository';
import { ArchiveService } from './archive.service';

const CODEX = {
  provider: 'codex' as const,
  model: 'gpt-5.5',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};

const NOW = '2026-11-26T12:00:00.000Z';
const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function pull(chat: string, verdict: PullView['verdict']): PullView {
  return {
    chat,
    project: '/p',
    url: 'https://github.com/a/b/pull/1',
    openedByAgent: true,
    verdict,
    events: [],
  };
}

/** A tarefa `c1`, que delegou a `c2` (que delegou a `c3`), e o chat solto `c4`. */
function world(pulls: PullView[] = []) {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-archive-'));
  roots.push(dir);
  const transcripts = new TranscriptsRepository(new FsAdapter(dir));
  const base = { title: 'Oi', runtime: CODEX, createdAt: '2026-11-26T10:00:00.000Z' };
  transcripts.save({ ...base, id: 'c1' });
  transcripts.save({ ...base, id: 'c2', parent: 'c1' });
  transcripts.save({ ...base, id: 'c3', parent: 'c2' });
  transcripts.save({ ...base, id: 'c4' });
  const turns = new TurnsRepository();
  const source = { execute: () => ok({ pulls }) };
  return {
    transcripts,
    turns,
    archive: new ArchiveService(transcripts, turns, source, new FixedMock()),
  };
}

function archivedAt(transcripts: TranscriptsRepository, id: string): unknown {
  const chat = transcripts.read(id);
  return chat.ok && chat.value.archivedAt;
}

describe('ArchiveService', () => {
  test('[CHARCS-BUS-U01] archives the chat and every chat it delegated, leaving the others; unarchiving brings them back', () => {
    const { transcripts, archive } = world([pull('c2', 'accepted')]);
    expect(archive.execute('c1', true)).toStrictEqual({
      ok: true,
      value: { id: 'c1', archived: true },
    });
    expect(['c1', 'c2', 'c3', 'c4'].map((id) => archivedAt(transcripts, id))).toStrictEqual([
      NOW,
      NOW,
      NOW,
      undefined,
    ]);
    expect(archive.execute('c1', false)).toStrictEqual({
      ok: true,
      value: { id: 'c1', archived: false },
    });
    expect(['c1', 'c2', 'c3'].map((id) => archivedAt(transcripts, id))).toStrictEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });

  test('[CHARCS-BUS-U02] a task with an open pull request, in any of its chats, is not archived', () => {
    const { transcripts, archive } = world([pull('c3', 'open')]);
    expect(archive.execute('c1', true)).toStrictEqual({
      ok: false,
      error: {
        code: 'open-pull',
        message:
          'A tarefa tem um PR aberto: ela só pode ser arquivada depois do merge (ou de fechá-lo).',
      },
    });
    expect(archivedAt(transcripts, 'c1')).toBe(undefined);
  });

  test('[CHARCS-BUS-U03] a task still working is not archived, but unarchiving is always allowed', () => {
    const { transcripts, turns, archive } = world();
    turns.start('c2');
    expect(archive.execute('c1', true)).toStrictEqual({
      ok: false,
      error: {
        code: 'busy',
        message: 'A tarefa ainda está trabalhando: espere ou interrompa antes de arquivar.',
      },
    });
    expect(archive.execute('c1', false).ok).toBe(true);
    expect(archivedAt(transcripts, 'c1')).toBe(undefined);
  });

  test('[CHARCS-BUS-U04] a chat that does not exist is an error', () => {
    expect(world().archive.execute('nada', true).ok).toBe(false);
  });
});
