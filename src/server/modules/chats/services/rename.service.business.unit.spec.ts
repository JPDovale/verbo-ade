import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { RecordsRepository } from '../../sandboxes/repositories/records.repository';
import { RenameService } from './rename.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-rename-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const RUNTIME = {
  provider: 'claude-code' as const,
  model: 'claude-opus-5-5',
  effort: 'medium' as const,
  permissionMode: 'auto' as const,
  allowedTools: [],
  disallowedTools: [],
};

/** Um chat que trabalha na cópia dada, na branch dada. */
function chatIn(id: string, path: string): Chat {
  return {
    id,
    title: '',
    runtime: RUNTIME,
    createdAt: '2026-11-28T09:00:00.000Z',
    project: '/repos/loja',
    worktree: { path, branch: 'verbo/busca-t1', from: 'origin/develop' },
  };
}

/**
 * A cópia de uma tarefa registrada (saída de origin/develop, na branch verbo/busca-t1), dois chats
 * nela e um em outra cópia, num repositório que já tem develop, main e taken.
 */
function world(kind: SandboxRecord['kind'] = 'task') {
  const records = new RecordsRepository(new FsAdapter(folder()));
  const record: SandboxRecord = {
    id: 'busca-t1',
    project: '/repos/loja',
    name: 'Busca',
    path: '/copias/busca',
    from: 'origin/develop',
    branch: 'verbo/busca-t1',
    ports: {},
    open: null,
    prepared: true,
    created: '2026-11-28T09:00:00.000Z',
    kind,
  };
  records.put(record);
  const transcripts = new TranscriptsRepository(new FsAdapter(folder()));
  transcripts.save(chatIn('orquestrador', '/copias/busca'));
  transcripts.save(chatIn('implementador', '/copias/busca'));
  transcripts.save(chatIn('outra', '/copias/outra'));
  const git = new GitMock(['/repos/loja', '/copias/busca', '/copias/outra'], 'Ana', {
    all: ['develop', 'main', 'taken'],
    current: 'verbo/busca-t1',
  });
  return {
    record,
    records,
    transcripts,
    git,
    rename: new RenameService(records, git, transcripts),
  };
}

/** A branch que o chat diz (o erro, se ele não se lê). */
function branchOf(transcripts: TranscriptsRepository, id: string): string | undefined {
  const chat = transcripts.read(id);
  return (chat.ok && chat.value.worktree?.branch) || undefined;
}

/** A recusa de um nome que não serve. */
function refused(name: string) {
  return {
    ok: false,
    error: {
      code: 'invalid-branch',
      message: `${name} não serve de nome: use uma branch válida que não seja a base (develop), main nem master.`,
    },
  };
}

describe('RenameService', () => {
  test('[RENAME-BUS-U01] renames the branch in git, in the record and in every chat of the copy', async () => {
    const { record, records, transcripts, git, rename } = world();
    expect(await rename.execute('/copias/busca', 'hunter/delete-vehicle')).toStrictEqual({
      ok: true,
      value: { ...record, branch: 'hunter/delete-vehicle' },
    });
    expect(git.renames).toStrictEqual([{ path: '/copias/busca', name: 'hunter/delete-vehicle' }]);
    expect(records.get('busca-t1')).toStrictEqual({
      ok: true,
      value: { ...record, branch: 'hunter/delete-vehicle' },
    });
    expect(branchOf(transcripts, 'orquestrador')).toBe('hunter/delete-vehicle');
    expect(branchOf(transcripts, 'implementador')).toBe('hunter/delete-vehicle');
    expect(branchOf(transcripts, 'outra')).toBe('verbo/busca-t1');
  });

  test('[RENAME-BUS-U02] the base, main, master or a name git refuses are not taken, and nothing changes', async () => {
    const { record, records, git, rename } = world();
    expect(await rename.execute('/copias/busca', 'develop')).toStrictEqual(refused('develop'));
    expect(await rename.execute('/copias/busca', 'master')).toStrictEqual(refused('master'));
    expect(await rename.execute('/copias/busca', 'com espaço')).toStrictEqual(
      refused('com espaço'),
    );
    expect(await rename.execute('/copias/busca', 'taken')).toStrictEqual({
      ok: false,
      error: { code: 'git-failed', message: "fatal: a branch named 'taken' already exists" },
    });
    expect(git.renames).toStrictEqual([]);
    expect(records.get('busca-t1')).toStrictEqual({ ok: true, value: record });
  });

  test('[RENAME-BUS-U03] a folder that is no copy, or a test slot, is refused', async () => {
    const { rename } = world();
    expect(await rename.execute('/copias/outra', 'edit-pack')).toStrictEqual({
      ok: false,
      error: {
        code: 'not-a-copy',
        message: '/copias/outra não é a cópia de trabalho de um sandbox.',
      },
    });
    expect(await world('slot').rename.execute('/copias/busca', 'edit-pack')).toStrictEqual({
      ok: false,
      error: {
        code: 'not-a-copy',
        message: '/copias/busca não é a cópia de trabalho de um sandbox.',
      },
    });
  });
});
