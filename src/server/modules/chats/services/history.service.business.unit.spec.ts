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
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-history-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const CHAT = { id: 'c1', title: 'Oi', runtime: CODEX, createdAt: 'agora' };
const BROKEN = { code: 'io-failed', message: 'sem permissão' };

describe('HistoryService', () => {
  test('[CHHISS-BUS-U01] the chat, its events, its account, whether a turn is running and the text arriving in it', () => {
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
        from: 0,
        events: [{ type: 'text', at: 'a', text: 'olá' }],
        connection: 'codex-trabalho',
        running: false,
        partial: null,
        pending: null,
      },
    });
    turns.start('c1');
    turns.arrive('c1', { kind: 'text', text: 'Pens' });
    expect(history.execute('c1')).toStrictEqual({
      ok: true,
      value: {
        chat: CHAT,
        from: 0,
        events: [{ type: 'text', at: 'a', text: 'olá' }],
        connection: 'codex-trabalho',
        running: true,
        partial: { kind: 'text', text: 'Pens' },
        pending: null,
      },
    });
    void turns.ask('c1', { kind: 'permission', tool: 'Bash', input: 'ls' });
    expect(history.execute('c1')).toStrictEqual({
      ok: true,
      value: {
        chat: CHAT,
        from: 0,
        events: [{ type: 'text', at: 'a', text: 'olá' }],
        connection: 'codex-trabalho',
        running: true,
        partial: { kind: 'text', text: 'Pens' },
        pending: { id: 'ask-1', ask: { kind: 'permission', tool: 'Bash', input: 'ls' } },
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

  test('[CHHISS-BUS-U03] with a cursor, only the events after it; a cursor past the end gives the history whole', () => {
    const transcripts = new TranscriptsRepository(new FsAdapter(root()));
    transcripts.save(CHAT);
    transcripts.append('c1', { type: 'text', at: 'a', text: 'olá' });
    transcripts.append('c1', { type: 'text', at: 'b', text: 'tudo bem?' });
    const history = new HistoryService(
      transcripts,
      new LinksRepository(new FsAdapter(root())),
      new TurnsRepository(),
    );
    const after = history.execute('c1', 1);
    expect(after.ok && [after.value.from, after.value.events]).toStrictEqual([
      1,
      [{ type: 'text', at: 'b', text: 'tudo bem?' }],
    ]);
    const past = history.execute('c1', 9);
    expect(past.ok && [past.value.from, past.value.events.length]).toStrictEqual([0, 2]);
  });
});
