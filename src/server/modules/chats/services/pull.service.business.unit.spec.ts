import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Worktree } from '../../../../shared/schemas/chat.schema';
import type { ChatPull } from '../../../../shared/schemas/pull.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { PullService } from './pull.service';

const AT = '2026-11-26T12:00:00.000Z';
const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const RUNTIME = {
  provider: 'codex' as const,
  model: 'gpt-5.5',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};

const COPY: Worktree = { path: '/copias/busca', branch: 'verbo/busca', from: 'main' };
const ITERATION: Worktree = { path: '/copias/iteracao', branch: 'verbo/iteracao', from: 'main' };

const PULL: ChatPull = {
  url: 'https://github.com/ana/loja/pull/7',
  details: {
    title: 'Busca por datas',
    state: 'open',
    draft: false,
    author: 'ana',
    head: 'verbo/busca',
    base: 'main',
    additions: 12,
    deletions: 3,
    changedFiles: 2,
    commits: 1,
    comments: 0,
    createdAt: AT,
    checks: { passed: 2, failed: 0, pending: 1, skipped: 0 },
    review: 'none',
  },
};

/** A cópia própria de cada chat: só `person` criou uma para iterar. */
const OWN = new Map([['person', ITERATION]]);

/** O chat `task` (com a cópia da tarefa), `person` (que criou uma para iterar) e `free` (sem cópia). */
function world(answer: Result<ChatPull | null, AppError> = ok(PULL)) {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-pull-'));
  roots.push(dir);
  const transcripts = new TranscriptsRepository(new FsAdapter(dir));
  const base = { title: 'Oi', runtime: RUNTIME, createdAt: AT };
  transcripts.save({ ...base, id: 'task', worktree: COPY });
  transcripts.save({ ...base, id: 'person', project: '/p/loja' });
  transcripts.save({ ...base, id: 'free' });
  const asked: { folder: string; branch: string }[] = [];
  const service = new PullService(
    transcripts,
    { execute: (chat) => ok(OWN.get(chat) ?? null) },
    {
      execute: (folder, branch) => {
        asked.push({ folder, branch });
        return Promise.resolve(answer);
      },
    },
  );
  return { service, asked };
}

describe('PullService', () => {
  test('[CHPULS-BUS-U01] reads the pull request of the branch of the chat’s working copy', async () => {
    const { service, asked } = world();
    expect(await service.execute('task')).toStrictEqual(ok({ pull: PULL }));
    expect(asked).toStrictEqual([{ folder: '/copias/busca', branch: 'verbo/busca' }]);
  });

  test('[CHPULS-BUS-U02] the person’s conversation uses the copy it created to iterate; without a copy there is no pull', async () => {
    const { service, asked } = world();
    expect(await service.execute('person')).toStrictEqual(ok({ pull: PULL }));
    expect(await service.execute('free')).toStrictEqual(ok({ pull: null }));
    expect(asked).toStrictEqual([{ folder: '/copias/iteracao', branch: 'verbo/iteracao' }]);
  });

  test('[CHPULS-BUS-U03] a chat that does not exist, or a failed read, is an error', async () => {
    expect((await world().service.execute('nenhum')).ok).toBe(false);
    const broken = fail({ code: 'io-failed', message: 'sem disco' });
    expect(await world(broken).service.execute('task')).toStrictEqual(broken);
  });
});
