import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { ListService } from './list.service';

const CODEX = {
  provider: 'codex' as const,
  model: 'gpt-5.5',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};
const CLAUDE = {
  provider: 'claude-code' as const,
  model: 'claude-opus-5-5',
  effort: 'high' as const,
  permissionMode: 'acceptEdits' as const,
  allowedTools: ['Bash'],
  disallowedTools: [],
};

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-list-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('ListService', () => {
  test('[CHLSTS-BUS-U01] the chats from the newest, the folders that are not a valid chat and the chats that iterate', () => {
    const dir = root();
    const transcripts = new TranscriptsRepository(new FsAdapter(dir));
    const old = { id: 'a', title: 'A', runtime: CODEX, createdAt: '2026-01-01' };
    const fresh = {
      id: 'b',
      title: 'B',
      runtime: CLAUDE,
      createdAt: '2026-02-01',
    };
    transcripts.save(old);
    transcripts.save(fresh);
    mkdirSync(join(dir, 'chats/c'));
    writeFileSync(join(dir, 'chats/c/chat.md'), 'sem frontmatter');
    const iterating = { iterates: (chat: { readonly id: string }) => chat.id === 'b' };
    expect(new ListService(transcripts, iterating).execute()).toStrictEqual({
      ok: true,
      value: {
        chats: [fresh, old],
        iterating: ['b'],
        invalid: [
          {
            scope: 'config',
            path: 'chats',
            message: 'chats/c/chat.md não começa com um frontmatter (---).',
          },
        ],
      },
    });
  });

  test('[CHLSTS-BUS-U02] without the chats folder there are no chats; a disk failure comes back', () => {
    const broken = { code: 'io-failed', message: 'sem permissão' };
    const none = { iterates: () => true };
    const empty = new ListService(new TranscriptsRepository(new FsAdapter(root())), none);
    const faulty = new ListService(
      new TranscriptsRepository(new FaultyMock(new FsAdapter(root()), { chats: broken })),
      none,
    );
    expect(empty.execute()).toStrictEqual({
      ok: true,
      value: { chats: [], invalid: [], iterating: [] },
    });
    expect(faulty.execute()).toStrictEqual({ ok: false, error: broken });
  });
});
