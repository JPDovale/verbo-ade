import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { LinksRepository } from '../repositories/links.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { TurnsRepository } from '../repositories/turns.repository';
import { HistoryService } from './history.service';

const CODEX = {
  provider: 'codex' as const,
  model: 'gpt-5.5',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'imago-chats-history-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const CHAT = { id: 'c1', title: 'Oi', runtime: CODEX, createdAt: 'agora' };
const BROKEN = { code: 'io-failed', message: 'sem permissão' };

describe('HistoryService', () => {
  test('[CHHISS-BUS-U01] the chat, its events, its account and whether a turn is running', () => {
    const transcripts = new TranscriptsRepository(new FsAdapter(root()));
    transcripts.save(CHAT);
    transcripts.append('c1', { type: 'text', at: 'a', text: 'olá' });
    const links = new LinksRepository(new FsAdapter(root()));
    links.link('c1', 'codex-trabalho');
    const turns = new TurnsRepository();
    const history = new HistoryService(transcripts, links, turns);
    expect(history.execute('c1')).toStrictEqual({
      ok: true,
      value: {
        chat: CHAT,
        events: [{ type: 'text', at: 'a', text: 'olá' }],
        connection: 'codex-trabalho',
        running: false,
      },
    });
    turns.start('c1');
    expect(history.execute('c1')).toStrictEqual({
      ok: true,
      value: {
        chat: CHAT,
        events: [{ type: 'text', at: 'a', text: 'olá' }],
        connection: 'codex-trabalho',
        running: true,
      },
    });
  });

  test('[CHHISS-BUS-U02] a missing chat, an unreadable history or unreadable links fail', () => {
    const config = root();
    new TranscriptsRepository(new FsAdapter(config)).save(CHAT);
    const unreadable = new TranscriptsRepository(
      new FaultyMock(new FsAdapter(config), { 'chats/c1/messages.jsonl': BROKEN }),
    );
    const links = new LinksRepository(new FsAdapter(root()));
    const brokenLinks = new LinksRepository(
      new FaultyMock(new FsAdapter(root()), { 'chats.yaml': BROKEN }),
    );
    const transcripts = new TranscriptsRepository(new FsAdapter(config));
    expect(new HistoryService(transcripts, links, new TurnsRepository()).execute('x').ok).toBe(
      false,
    );
    expect(
      new HistoryService(unreadable, links, new TurnsRepository()).execute('c1'),
    ).toStrictEqual({ ok: false, error: BROKEN });
    expect(
      new HistoryService(transcripts, brokenLinks, new TurnsRepository()).execute('c1'),
    ).toStrictEqual({ ok: false, error: BROKEN });
  });
});
