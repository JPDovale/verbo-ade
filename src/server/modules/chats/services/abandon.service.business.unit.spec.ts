import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { TurnsRepository } from '../repositories/turns.repository';
import { AbandonService } from './abandon.service';
import { StopService } from './stop.service';

const CODEX = {
  provider: 'codex' as const,
  model: 'gpt-5.5',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** A tarefa `c1`, que delegou a `c2`. */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-abandon-'));
  roots.push(dir);
  const transcripts = new TranscriptsRepository(new FsAdapter(dir));
  const base = { title: 'Oi', runtime: CODEX, createdAt: '2026-11-26T10:00:00.000Z' };
  transcripts.save({ ...base, id: 'c1' });
  transcripts.save({ ...base, id: 'c2', parent: 'c1' });
  const turns = new TurnsRepository();
  return {
    transcripts,
    turns,
    abandon: new AbandonService(transcripts, new StopService(turns), new FixedMock()),
  };
}

describe('AbandonService', () => {
  test('[CHABNS-BUS-U01] marks the task as abandoned and interrupts what still runs in it; resuming clears the mark', () => {
    const { transcripts, turns, abandon } = world();
    const stopped: string[] = [];
    turns.start('c2');
    turns.bind('c2', () => stopped.push('c2'));
    expect(abandon.execute('c1', true)).toStrictEqual({
      ok: true,
      value: { id: 'c1', abandoned: true },
    });
    const read = transcripts.read('c1');
    expect(read.ok && read.value.abandonedAt).toBe('2026-11-26T12:00:00.000Z');
    expect(stopped).toStrictEqual(['c2']);
    expect(abandon.execute('c1', false)).toStrictEqual({
      ok: true,
      value: { id: 'c1', abandoned: false },
    });
    const resumed = transcripts.read('c1');
    expect(resumed.ok && resumed.value.abandonedAt).toBe(undefined);
  });

  test('[CHABNS-BUS-U02] a chat that does not exist is an error', () => {
    expect(world().abandon.execute('nada', true).ok).toBe(false);
  });
});
