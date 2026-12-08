import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { chatsContract } from '../../../../shared/contracts/chats.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ok } from '../../../../shared/kernel/result';
import type { ChatPull } from '../../../../shared/schemas/pull.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { PullService } from '../services/pull.service';
import { PullHandler } from './pull.handler';

const AT = '2026-11-26T12:00:00.000Z';
const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const PULL: ChatPull = {
  url: 'https://github.com/ana/loja/pull/7',
  details: {
    title: 'Busca por datas',
    state: 'merged',
    draft: false,
    author: 'ana',
    head: 'verbo/busca',
    base: 'main',
    additions: 12,
    deletions: 3,
    changedFiles: 2,
    commits: 1,
    comments: 4,
    createdAt: AT,
    checks: { passed: 3, failed: 0, pending: 0, skipped: 1 },
    review: 'approved',
  },
};

/** O chat `task`, com a cópia da tarefa na branch `verbo/busca`, que tem um PR. */
function world(): PullHandler {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-pull-handler-'));
  roots.push(dir);
  const transcripts = new TranscriptsRepository(new FsAdapter(dir));
  transcripts.save({
    id: 'task',
    title: 'Oi',
    createdAt: AT,
    worktree: { path: '/copias/busca', branch: 'verbo/busca', from: 'main' },
    runtime: {
      provider: 'codex',
      model: 'gpt-5.5',
      reasoningEffort: 'high',
      approvalPolicy: 'never',
      sandbox: 'workspace-write',
    },
  });
  const service = new PullService(
    transcripts,
    { execute: () => ok(null) },
    { execute: () => Promise.resolve(ok(PULL)) },
  );
  return new PullHandler(service);
}

describe('PullHandler (contract)', () => {
  test('[CHPLHD-CTR-U01] serves the pull operation of the chats contract', () => {
    expect(world().contract).toBe(chatsContract.pull);
  });

  test('[CHPLHD-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(await dispatch(world(), { id: 'task' })).toStrictEqual({
      ok: true,
      value: { pull: PULL },
    });
  });
});
