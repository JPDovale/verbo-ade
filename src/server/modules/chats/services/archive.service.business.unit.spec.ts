import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { ScriptedMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { BackgroundRepository } from '../../commands/repositories/background.repository';
import { CloseService } from '../../commands/services/close.service';
import { StartService } from '../../commands/services/start.service';
import { LimitsRepository } from '../../machine/repositories/limits.repository';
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

/** O que todo chat do mundo tem (o título, o runtime, quando nasceu). */
const BASE = { title: 'Oi', runtime: CODEX, createdAt: '2026-11-26T10:00:00.000Z' };

/**
 * A tarefa `c1`, que delegou a `c2` (que delegou a `c3`), e o chat solto `c4`, com os comandos em
 * background da máquina (os processos de mentira do supervisor).
 */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-archive-'));
  roots.push(dir);
  const transcripts = new TranscriptsRepository(new FsAdapter(dir));
  transcripts.save({ ...BASE, id: 'c1' });
  transcripts.save({ ...BASE, id: 'c2', parent: 'c1' });
  transcripts.save({ ...BASE, id: 'c3', parent: 'c2' });
  transcripts.save({ ...BASE, id: 'c4' });
  const turns = new TurnsRepository();
  const supervisor = new ScriptedMock();
  const background = new BackgroundRepository();
  const machine = { limits: new LimitsRepository(new FsAdapter(dir)), clock: new FixedMock() };
  return {
    transcripts,
    turns,
    supervisor,
    background,
    start: new StartService(background, supervisor, new GitMock([]), machine),
    archive: new ArchiveService(transcripts, turns, new FixedMock(), new CloseService(background)),
  };
}

function archivedAt(transcripts: TranscriptsRepository, id: string): unknown {
  const chat = transcripts.read(id);
  return chat.ok && chat.value.archivedAt;
}

describe('ArchiveService', () => {
  test('[CHARCS-BUS-U01] archives the chat and every chat it delegated, leaving the others; unarchiving brings them back', () => {
    const { transcripts, archive } = world();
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

  test('[CHARCS-BUS-U05] archiving stops the background commands of every chat of the task, whole groups, and they leave the list; a running one does not refuse it, and the loose chat keeps its own', async () => {
    const w = world();
    await w.start.execute({ chat: 'c1', command: 'pnpm dev', home: '/work' });
    await w.start.execute({ chat: 'c3', command: 'pnpm watch', home: '/work' });
    await w.start.execute({ chat: 'c4', command: 'pnpm build', home: '/work' });
    expect(w.archive.execute('c1', true)).toStrictEqual({
      ok: true,
      value: { id: 'c1', archived: true },
    });
    expect(w.supervisor.spawned.map((spawned) => spawned.stopped)).toStrictEqual([
      true,
      true,
      false,
    ]);
    expect(w.background.ids()).toStrictEqual(['bg-t3']);
  });

  test('[CHARCS-BUS-U06] unarchiving stops nothing', async () => {
    const w = world();
    await w.start.execute({ chat: 'c1', command: 'pnpm dev', home: '/work' });
    expect(w.archive.execute('c1', false).ok).toBe(true);
    expect(w.supervisor.spawned.map((spawned) => spawned.stopped)).toStrictEqual([false]);
    expect(w.background.ids()).toStrictEqual(['bg-t1']);
  });

  test("[CHARCS-BUS-U07] archiving also stops the background commands of the subagents the chats of the task called, at any level, and not those of a loose chat's subagent", async () => {
    const w = world();
    w.transcripts.save({ ...BASE, id: 's1', subagent: { caller: 'c2', label: 'mapa' } });
    w.transcripts.save({ ...BASE, id: 's2', subagent: { caller: 's1', label: 'parte' } });
    w.transcripts.save({ ...BASE, id: 's3', subagent: { caller: 'c4', label: 'outra' } });
    await w.start.execute({ chat: 's1', command: 'pnpm dev', home: '/work' });
    await w.start.execute({ chat: 's2', command: 'pnpm watch', home: '/work' });
    await w.start.execute({ chat: 's3', command: 'pnpm build', home: '/work' });
    expect(w.archive.execute('c1', true)).toStrictEqual({
      ok: true,
      value: { id: 'c1', archived: true },
    });
    expect(w.supervisor.spawned.map((spawned) => spawned.stopped)).toStrictEqual([
      true,
      true,
      false,
    ]);
    expect(w.background.ids()).toStrictEqual(['bg-t3']);
  });
});
