import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import { IgnoreRepository } from '../repositories/ignore.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { PicturesService } from './pictures.service';
import { RecordService } from './record.service';

const CODEX = {
  provider: 'codex' as const,
  model: 'gpt-5.5',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-record-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const AT = '2026-11-26T12:00:00.000Z';

const CHAT: Chat = { id: 'c1', title: '', runtime: CODEX, createdAt: AT };

function service(documents: DocumentsProvider): {
  record: RecordService;
  transcripts: TranscriptsRepository;
} {
  const transcripts = new TranscriptsRepository(documents);
  transcripts.save(CHAT);
  return {
    record: new RecordService(
      transcripts,
      new IgnoreRepository(documents),
      new FixedMock(AT),
      new PicturesService(transcripts, documents, new FixedMock(AT)),
    ),
    transcripts,
  };
}

function history(dir: string): string {
  return readFileSync(join(dir, 'chats/c1/messages.jsonl'), 'utf8');
}

describe('RecordService', () => {
  test('[CHRECS-BUS-U01] the user message saves the images, names the chat and ignores the outputs', () => {
    const dir = root();
    const { record, transcripts } = service(new FsAdapter(dir));
    const recorded = record.execute(CHAT, {
      kind: 'user',
      text: '  Liste os arquivos\nda pasta',
      images: [{ name: 'tela.png', mediaType: 'image/png', data: 'iVBORw0K' }],
    });
    expect(recorded).toStrictEqual({
      ok: true,
      value: {
        chat: { ...CHAT, title: 'Liste os arquivos', lastAt: AT },
        images: [
          {
            path: `${join(dir, 'chats/c1/attachments')}/t1.png`,
            mediaType: 'image/png',
            data: 'iVBORw0K',
          },
        ],
      },
    });
    expect(history(dir)).toBe(
      `{"type":"user","at":"${AT}","text":"  Liste os arquivos\\nda pasta","images":["attachments/t1.png"]}\n`,
    );
    expect(transcripts.read('c1')).toStrictEqual({
      ok: true,
      value: { ...CHAT, title: 'Liste os arquivos', lastAt: AT },
    });
    expect(readFileSync(join(dir, '.gitignore'), 'utf8')).toBe(
      [
        '# Verbo ADE: a saída dos comandos dos chats fica só nesta máquina\nchats/*/outputs/\n',
        '# Verbo ADE: a saída das execuções de testes fica só nesta máquina\ntests/*/output.log\n',
        '# Verbo ADE: a mesma saída com as cores, também só nesta máquina\ntests/*/output.ansi\n',
        '# Verbo ADE: as cópias de segurança dos arquivos (a última gravação boa) ficam só aqui\n*.bak\n',
        '# Verbo ADE: o uso da janela de contexto ao vivo de cada chat fica só aqui\ncontext.json\n',
        '# Verbo ADE: o lock do processo que usa a pasta (com o PID dele)\nserver.lock\n',
        '# Verbo ADE: os arquivos que não valiam, postos de lado, ficam só aqui\nquarantine/\n',
      ].join('\n'),
    );
  });

  test('[CHRECS-BUS-U02] a chat with a title keeps it; only images name it "Imagem"; long lines are cut', () => {
    const { record, transcripts } = service(new FsAdapter(root()));
    transcripts.save({ ...CHAT, title: 'Antigo' });
    transcripts.save({ ...CHAT, id: 'c2' });
    transcripts.save({ ...CHAT, id: 'c3' });
    const titled = record.execute(CHAT, { kind: 'user', text: 'oi', images: [] });
    const pictured = record.execute({ ...CHAT, id: 'c2' }, { kind: 'user', text: ' ', images: [] });
    const long = record.execute(
      { ...CHAT, id: 'c3' },
      { kind: 'user', text: 'a'.repeat(70), images: [] },
    );
    expect(titled.ok && titled.value.chat.title).toBe('Antigo');
    expect(pictured.ok && pictured.value.chat.title).toBe('Imagem');
    expect(long.ok && long.value.chat.title).toBe(`${'a'.repeat(60)}…`);
  });

  test('[CHRECS-BUS-U12] a new message resumes an abandoned task, starts over after a concluded one and keeps what another wrote meanwhile', () => {
    const { record, transcripts } = service(new FsAdapter(root()));
    transcripts.save({
      ...CHAT,
      title: 'Tarefa',
      abandonedAt: AT,
      concludedAt: AT,
      archivedAt: AT,
    });
    const recorded = record.execute(CHAT, { kind: 'user', text: 'De novo', images: [] });
    expect(recorded.ok && recorded.value.chat).toStrictEqual({
      ...CHAT,
      title: 'Tarefa',
      archivedAt: AT,
      lastAt: AT,
    });
  });

  test('[CHRECS-BUS-U03] a provider event gets the time; a command output goes to outputs/', () => {
    const dir = root();
    const { record } = service(new FsAdapter(dir));
    record.execute(CHAT, { kind: 'event', event: { type: 'text', text: 'Olá' } });
    expect(
      record.execute(CHAT, {
        kind: 'event',
        event: { type: 'result', call: 'item/1', ok: true, summary: 'a.txt', output: 'a.txt\n' },
      }),
    ).toStrictEqual({ ok: true, value: { chat: CHAT, images: [] } });
    record.execute(CHAT, {
      kind: 'event',
      event: { type: 'result', call: 'p1', ok: true, summary: 'ok', output: '' },
    });
    expect(history(dir)).toBe(
      [
        `{"type":"text","text":"Olá","at":"${AT}"}`,
        `{"type":"result","call":"item/1","ok":true,"summary":"a.txt","at":"${AT}","output":"outputs/t1-item_1.log"}`,
        `{"type":"result","call":"p1","ok":true,"summary":"ok","at":"${AT}"}`,
        '',
      ].join('\n'),
    );
    expect(readFileSync(join(dir, 'chats/c1/outputs/t1-item_1.log'), 'utf8')).toBe('a.txt\n');
  });

  test('[CHRECS-BUS-U04] an image from the provider goes to attachments/', () => {
    const dir = root();
    const { record } = service(new FsAdapter(dir));
    record.execute(CHAT, {
      kind: 'event',
      event: { type: 'image', mediaType: 'image/webp', data: 'UklGRg==' },
    });
    expect(history(dir)).toBe(`{"type":"image","at":"${AT}","path":"attachments/t1.webp"}\n`);
    expect(existsSync(join(dir, 'chats/c1/attachments/t1.webp'))).toBe(true);
  });

  test('[CHRECS-BUS-U05] the end of the turn is recorded, and a new provider session is saved', () => {
    const dir = root();
    const { record, transcripts } = service(new FsAdapter(dir));
    const same = record.execute(
      { ...CHAT, session: 's1' },
      { kind: 'end', ok: true, session: 's1' },
    );
    const none = record.execute(CHAT, { kind: 'end', ok: false, session: undefined });
    const fresh = record.execute(CHAT, { kind: 'end', ok: true, session: 'th-9' });
    expect(same).toStrictEqual({
      ok: true,
      value: { chat: { ...CHAT, session: 's1', lastAt: AT }, images: [] },
    });
    expect(none).toStrictEqual({
      ok: true,
      value: { chat: { ...CHAT, session: 's1', lastAt: AT }, images: [] },
    });
    expect(fresh).toStrictEqual({
      ok: true,
      value: { chat: { ...CHAT, session: 'th-9', lastAt: AT }, images: [] },
    });
    expect(transcripts.read('c1')).toStrictEqual({
      ok: true,
      value: { ...CHAT, session: 'th-9', lastAt: AT },
    });
    expect(history(dir)).toBe(
      [true, false, true].map((ok) => `{"type":"end","at":"${AT}","ok":${ok}}\n`).join(''),
    );
  });

  test('[CHRECS-BUS-U06] a failure writing the history, an image or an output comes back', () => {
    const dir = root();
    const broken = { code: 'io-failed', message: 'disco cheio' };
    const { record } = service(
      new FaultyMock(new FsAdapter(dir), {
        'chats/c1/messages.jsonl': broken,
        'chats/c1/attachments/t1.png': broken,
        'chats/c1/outputs/t2-c.log': broken,
        '.gitignore': broken,
      }),
    );
    const failed = { ok: false, error: broken };
    expect(record.execute(CHAT, { kind: 'user', text: 'oi', images: [] })).toStrictEqual(failed);
    expect(
      record.execute(CHAT, {
        kind: 'event',
        event: { type: 'image', mediaType: 'image/png', data: 'AA==' },
      }),
    ).toStrictEqual(failed);
    expect(
      record.execute(CHAT, {
        kind: 'event',
        event: { type: 'result', call: 'c', ok: true, summary: '', output: 'x' },
      }),
    ).toStrictEqual(failed);
    expect(record.execute(CHAT, { kind: 'end', ok: true, session: undefined })).toStrictEqual(
      failed,
    );
  });

  test('[CHRECS-BUS-U07] a failure saving an image of the user or the chat.md stops the recording', () => {
    const dir = root();
    const broken = { code: 'io-failed', message: 'disco cheio' };
    const { record } = service(new FsAdapter(dir));
    const faulty = new RecordService(
      new TranscriptsRepository(
        new FaultyMock(new FsAdapter(dir), {
          'chats/c1/attachments/t1.jpg': broken,
          'chats/c1/chat.md': broken,
        }),
      ),
      new IgnoreRepository(new FsAdapter(dir)),
      new FixedMock(AT),
      new PicturesService(
        new TranscriptsRepository(new FsAdapter(dir)),
        new FsAdapter(dir),
        new FixedMock(AT),
      ),
    );
    const image = { name: 'a.jpg', mediaType: 'image/jpeg' as const, data: 'AA==' };
    expect(faulty.execute(CHAT, { kind: 'user', text: 'oi', images: [image] })).toStrictEqual({
      ok: false,
      error: broken,
    });
    expect(faulty.execute(CHAT, { kind: 'user', text: 'oi', images: [] })).toStrictEqual({
      ok: false,
      error: broken,
    });
    expect(faulty.execute(CHAT, { kind: 'end', ok: true, session: 's' })).toStrictEqual({
      ok: false,
      error: broken,
    });
    expect(record.execute(CHAT, { kind: 'end', ok: true, session: undefined }).ok).toBe(true);
  });

  test('[CHRECS-BUS-U08] the usage is recorded with its time, and the chat.md keeps the last one with its parts; the text arriving is never recorded', () => {
    const dir = root();
    const { record, transcripts } = service(new FsAdapter(dir));
    const parts = [
      { part: 'system' as const, tokens: 300 },
      { part: 'messages' as const, tokens: 600 },
    ];
    const context = { at: AT, used: 900, limit: 1000, parts };
    expect(
      record.execute(CHAT, {
        kind: 'event',
        event: { type: 'usage', used: 900, limit: 1000, parts },
      }),
    ).toStrictEqual({ ok: true, value: { chat: { ...CHAT, context }, images: [] } });
    expect(transcripts.read('c1')).toStrictEqual({ ok: true, value: { ...CHAT, context } });
    expect(
      record.execute(CHAT, {
        kind: 'event',
        event: { type: 'partial', kind: 'text', text: 'Ol' },
      }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'not-recorded', message: 'O texto que está chegando não é gravado.' },
    });
    expect(history(dir)).toBe(
      `${JSON.stringify({ type: 'usage', used: 900, limit: 1000, parts, at: AT })}\n`,
    );
  });

  test('[CHRECS-BUS-U09] the resume of an interrupted turn is a mark in the history, with its time', () => {
    const dir = root();
    const { record, transcripts } = service(new FsAdapter(dir));
    expect(record.execute(CHAT, { kind: 'resume' })).toStrictEqual({
      ok: true,
      value: { chat: CHAT, images: [] },
    });
    expect(history(dir)).toBe(`{"type":"resume","at":"${AT}"}\n`);
    expect(transcripts.read('c1')).toStrictEqual({ ok: true, value: CHAT });
  });

  test('[CHRECS-BUS-U10] the provider session is saved in the chat.md right away, and the same one changes nothing', () => {
    const dir = root();
    const { record, transcripts } = service(new FsAdapter(dir));
    expect(record.execute(CHAT, { kind: 'session', session: 'th-1' })).toStrictEqual({
      ok: true,
      value: { chat: { ...CHAT, session: 'th-1' }, images: [] },
    });
    expect(transcripts.read('c1')).toStrictEqual({ ok: true, value: { ...CHAT, session: 'th-1' } });
    const faulty = new RecordService(
      new TranscriptsRepository(
        new FaultyMock(new FsAdapter(dir), {
          'chats/c1/chat.md': { code: 'io-failed', message: 'disco cheio' },
        }),
      ),
      new IgnoreRepository(new FsAdapter(dir)),
      new FixedMock(AT),
      new PicturesService(transcripts, new FsAdapter(dir), new FixedMock(AT)),
    );
    expect(
      faulty.execute({ ...CHAT, session: 'th-1' }, { kind: 'session', session: 'th-1' }),
    ).toStrictEqual({ ok: true, value: { chat: { ...CHAT, session: 'th-1' }, images: [] } });
    expect(faulty.execute(CHAT, { kind: 'session', session: 'th-2' })).toStrictEqual({
      ok: false,
      error: { code: 'io-failed', message: 'disco cheio' },
    });
    expect(existsSync(join(dir, 'chats/c1/messages.jsonl'))).toBe(false);
  });

  test('[CHRECS-BUS-U11] a failure writing the resume mark comes back', () => {
    const broken = { code: 'io-failed', message: 'disco cheio' };
    const { record } = service(
      new FaultyMock(new FsAdapter(root()), { 'chats/c1/messages.jsonl': broken }),
    );
    expect(record.execute(CHAT, { kind: 'resume' })).toStrictEqual({ ok: false, error: broken });
  });

  test('[CHRECS-BUS-U13] a reading from the middle of the turn keeps the size of the window the chat.md already knew; the full one at the end takes its place', () => {
    const dir = root();
    const { record, transcripts } = service(new FsAdapter(dir));
    const parts = [{ part: 'messages' as const, tokens: 900 }];
    record.execute(CHAT, {
      kind: 'event',
      event: { type: 'usage', used: 900, limit: 1000, parts },
    });
    record.execute(CHAT, { kind: 'event', event: { type: 'usage', used: 950, live: true } });
    expect(transcripts.read('c1')).toStrictEqual({
      ok: true,
      value: { ...CHAT, context: { at: AT, used: 950, live: true, limit: 1000 } },
    });
    record.execute(CHAT, {
      kind: 'event',
      event: { type: 'usage', used: 960, limit: 2000, parts },
    });
    expect(transcripts.read('c1')).toStrictEqual({
      ok: true,
      value: { ...CHAT, context: { at: AT, used: 960, limit: 2000, parts } },
    });
  });
});
