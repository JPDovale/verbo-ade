import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { AdvanceService } from './advance.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-advance-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um chat de tarefa num projeto, na cópia de trabalho dela. */
const TASK: Chat = {
  id: 'tarefa',
  title: '',
  runtime: {
    provider: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'high',
    permissionMode: 'acceptEdits',
    allowedTools: [],
    disallowedTools: [],
  },
  createdAt: '2026-12-07T09:00:00.000Z',
  project: '/repos/loja',
  worktree: { path: '/copias/revisao', branch: 'verbo/revisao-12', from: 'main' },
};

/** O chat que revisa o pull request 12 de ana/loja, no commit abc123. */
const REVIEWING: Chat = {
  ...TASK,
  id: 'revisao',
  review: { repository: 'ana/loja', number: 12, commit: 'abc123', login: 'ana' },
};

/** Os dois chats gravados e o HEAD da cópia em fff999. */
function world() {
  const git = new GitMock([]);
  git.heads.set('/copias/revisao', 'fff999');
  const transcripts = new TranscriptsRepository(new FsAdapter(folder()));
  transcripts.save(TASK);
  transcripts.save(REVIEWING);
  return { transcripts, advance: new AdvanceService(git, transcripts) };
}

describe('AdvanceService', () => {
  test('[CHADVC-BUS-U01] the HEAD of the copy becomes the reviewed commit of the chat', async () => {
    const w = world();
    expect(await w.advance.execute('revisao', '/copias/revisao')).toStrictEqual({
      ok: true,
      value: 'fff999',
    });
    const saved = w.transcripts.read('revisao');
    expect(saved.ok && saved.value.review).toStrictEqual({
      repository: 'ana/loja',
      number: 12,
      commit: 'fff999',
      login: 'ana',
    });
  });

  test('[CHADVC-BUS-U02] a chat that reviews nothing stays as it is', async () => {
    const w = world();
    expect(await w.advance.execute('tarefa', '/copias/revisao')).toStrictEqual({
      ok: false,
      error: { code: 'not-reviewing', message: 'Este chat não revisa um pull request.' },
    });
    const saved = w.transcripts.read('tarefa');
    expect(saved.ok && saved.value.review).toBe(undefined);
  });

  test('[CHADVC-BUS-U03] a chat that does not exist is an error', async () => {
    const w = world();
    const done = await w.advance.execute('nenhum', '/copias/revisao');
    expect(done.ok).toBe(false);
  });
});
