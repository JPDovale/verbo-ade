import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { TranscriptsRepository } from './transcripts.repository';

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
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcripts-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const CHAT: Chat = {
  id: '2026-11-26-t1',
  title: 'Arquivos',
  runtime: CLAUDE,
  createdAt: '2026-11-26T12:00:00.000Z',
};

const BROKEN = { code: 'io-failed', message: 'disco cheio' };

/** Um agente, como o assunto de um chat. */
function agent(slug: string) {
  return { kind: 'agent' as const, slug };
}

describe('TranscriptsRepository', () => {
  test('[CHTRAN-BUS-U01] saves the chat.md with the attachments and outputs folders, and reads it back', () => {
    const dir = root();
    const transcripts = new TranscriptsRepository(new FsAdapter(dir));
    expect(transcripts.save(CHAT)).toStrictEqual({ ok: true, value: CHAT });
    expect(readFileSync(join(dir, 'chats/2026-11-26-t1/chat.md'), 'utf8')).toBe(
      [
        '---',
        'version: 1',
        'title: Arquivos',
        'runtime:',
        '  provider: claude-code',
        '  model: claude-opus-5-5',
        '  effort: high',
        '  permissionMode: acceptEdits',
        '  allowedTools:',
        '    - Bash',
        '  disallowedTools: []',
        'createdAt: 2026-11-26T12:00:00.000Z',
        '---',
        '',
        '',
      ].join('\n'),
    );
    expect(existsSync(join(dir, 'chats/2026-11-26-t1/attachments'))).toBe(true);
    expect(existsSync(join(dir, 'chats/2026-11-26-t1/outputs'))).toBe(true);
    expect(transcripts.read('2026-11-26-t1')).toStrictEqual({ ok: true, value: CHAT });
  });

  test('[CHTRAN-BUS-U02] refuses an id that is not kebab-case before touching the disk', () => {
    const transcripts = new TranscriptsRepository(new FsAdapter(root()));
    const refusal = {
      ok: false,
      error: {
        code: 'invalid-chat-id',
        message: '(raiz): Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    };
    expect(transcripts.read('../x')).toStrictEqual(refusal);
    expect(transcripts.save({ ...CHAT, id: 'Ab' })).toStrictEqual(refusal);
  });

  test('[CHTRAN-BUS-U03] a chat.md outside the schema is invalid', () => {
    const dir = root();
    mkdirSync(join(dir, 'chats/x'), { recursive: true });
    writeFileSync(join(dir, 'chats/x/chat.md'), '---\ntitle: X\nprovider: gemini\n---\n');
    expect(new TranscriptsRepository(new FsAdapter(dir)).read('x')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-chat',
        message:
          'chats/x/chat.md: runtime: Invalid input: expected object, received undefined; createdAt: Invalid input: expected string, received undefined',
      },
    });
  });

  test('[CHTRAN-BUS-U04] lists the chats from the newest, with what is not a chat apart', () => {
    const dir = root();
    const transcripts = new TranscriptsRepository(new FsAdapter(dir));
    transcripts.save(CHAT);
    transcripts.save({ ...CHAT, id: 'newer', createdAt: '2026-11-27T08:00:00.000Z' });
    writeFileSync(join(dir, 'chats/notes.txt'), '');
    expect(transcripts.list()).toStrictEqual({
      ok: true,
      value: {
        chats: [{ ...CHAT, id: 'newer', createdAt: '2026-11-27T08:00:00.000Z' }, CHAT],
        invalid: [
          {
            scope: 'config',
            path: 'chats',
            message: 'chats/notes.txt: só pastas de chat moram aqui.',
          },
        ],
      },
    });
  });

  test('[CHTRAN-BUS-U05] appends events one per line and reads them in order', () => {
    const dir = root();
    const transcripts = new TranscriptsRepository(new FsAdapter(dir));
    transcripts.save(CHAT);
    const user = { type: 'user' as const, at: 'a', text: 'oi', images: [] };
    const end = { type: 'end' as const, at: 'b', ok: true };
    expect(transcripts.append(CHAT.id, user)).toStrictEqual({ ok: true, value: user });
    transcripts.append(CHAT.id, end);
    expect(readFileSync(join(dir, 'chats/2026-11-26-t1/messages.jsonl'), 'utf8')).toBe(
      '{"type":"user","at":"a","text":"oi","images":[]}\n{"type":"end","at":"b","ok":true}\n',
    );
    expect(transcripts.events(CHAT)).toStrictEqual({ ok: true, value: [user, end] });
  });

  test('[CHTRAN-BUS-U06] without a history there are no events; a broken line becomes an error in its place', () => {
    const dir = root();
    const transcripts = new TranscriptsRepository(new FsAdapter(dir));
    expect(transcripts.events(CHAT)).toStrictEqual({ ok: true, value: [] });
    mkdirSync(join(dir, 'chats/2026-11-26-t1'), { recursive: true });
    writeFileSync(
      join(dir, 'chats/2026-11-26-t1/messages.jsonl'),
      '{"type":"text","at":"a","text":"oi"}\n\nnão é json\n{"type":"nada","at":"b"}\n',
    );
    expect(transcripts.events(CHAT)).toStrictEqual({
      ok: true,
      value: [
        { type: 'text', at: 'a', text: 'oi' },
        { type: 'error', at: CHAT.createdAt, message: 'messages.jsonl, linha 3: não é JSON.' },
        {
          type: 'error',
          at: CHAT.createdAt,
          message:
            "messages.jsonl, linha 4: type: Invalid discriminator value. Expected 'user' | 'text' | 'reasoning' | 'tool' | 'result' | 'image' | 'error' | 'usage' | 'retarget' | 'ask' | 'resume' | 'end' | 'evals'",
        },
      ],
    });
  });

  test('[CHTRAN-BUS-U07] saves images in attachments and outputs in outputs, and reads them back', () => {
    const dir = root();
    const transcripts = new TranscriptsRepository(new FsAdapter(dir));
    expect(transcripts.saveImage(CHAT.id, 't1.png', 'iVBORw0K')).toStrictEqual({
      ok: true,
      value: {
        path: 'attachments/t1.png',
        absolute: `${join(dir, 'chats/2026-11-26-t1/attachments')}/t1.png`,
      },
    });
    expect(transcripts.saveOutput(CHAT.id, 't2-c1.log', 'a.txt\n')).toStrictEqual({
      ok: true,
      value: 'outputs/t2-c1.log',
    });
    expect(transcripts.readBytes(CHAT.id, 'attachments/t1.png')).toStrictEqual({
      ok: true,
      value: 'iVBORw0K',
    });
    expect(transcripts.readText(CHAT.id, 'outputs/t2-c1.log')).toStrictEqual({
      ok: true,
      value: 'a.txt\n',
    });
  });

  test('[CHTRAN-BUS-U08] removes the whole folder of a chat that exists', () => {
    const dir = root();
    const transcripts = new TranscriptsRepository(new FsAdapter(dir));
    transcripts.save(CHAT);
    expect(transcripts.remove(CHAT.id)).toStrictEqual({ ok: true, value: CHAT.id });
    expect(existsSync(join(dir, 'chats/2026-11-26-t1'))).toBe(false);
    expect(transcripts.remove(CHAT.id).ok).toBe(false);
  });

  test('[CHTRAN-BUS-U09] disk failures come back as they are', () => {
    const dir = root();
    new TranscriptsRepository(new FsAdapter(dir)).save(CHAT);
    const faulty = new TranscriptsRepository(
      new FaultyMock(new FsAdapter(dir), {
        chats: BROKEN,
        'chats/2026-11-26-t1/outputs': BROKEN,
        'chats/2026-11-26-t1/messages.jsonl': BROKEN,
        'chats/2026-11-26-t1/attachments': BROKEN,
        'chats/2026-11-26-t1/outputs/a.log': BROKEN,
        'chats/2026-11-26-t1': BROKEN,
      }),
    );
    const failed = { ok: false, error: BROKEN };
    expect(faulty.list()).toStrictEqual(failed);
    expect(faulty.save(CHAT)).toStrictEqual(failed);
    expect(faulty.append(CHAT.id, { type: 'end', at: 'a', ok: true })).toStrictEqual(failed);
    expect(faulty.events(CHAT)).toStrictEqual(failed);
    expect(faulty.saveImage(CHAT.id, 'a.png', 'AA==')).toStrictEqual(failed);
    expect(faulty.saveOutput(CHAT.id, 'a.log', 'x')).toStrictEqual(failed);
    expect(faulty.remove(CHAT.id)).toStrictEqual(failed);
  });

  test('[CHTRAN-BUS-U10] a failure writing the chat.md or the image is returned', () => {
    const dir = root();
    const faulty = new TranscriptsRepository(
      new FaultyMock(new FsAdapter(dir), {
        'chats/2026-11-26-t1/chat.md': BROKEN,
        'chats/2026-11-26-t1/attachments/a.png': BROKEN,
      }),
    );
    expect(faulty.save(CHAT)).toStrictEqual({ ok: false, error: BROKEN });
    expect(faulty.saveImage(CHAT.id, 'a.png', 'AA==')).toStrictEqual({ ok: false, error: BROKEN });
    expect(faulty.read(CHAT.id).ok).toBe(false);
  });

  test('[CHTRAN-BUS-U11] lists by the last message: an old chat that just talked comes first', () => {
    const transcripts = new TranscriptsRepository(new FsAdapter(root()));
    transcripts.save({ ...CHAT, id: 'old', lastAt: '2026-11-28T09:00:00.000Z' });
    transcripts.save({ ...CHAT, id: 'newer', createdAt: '2026-11-27T08:00:00.000Z' });
    transcripts.save(CHAT);
    const listed = transcripts.list();
    expect(listed.ok && listed.value.chats.map((chat) => chat.id)).toStrictEqual([
      'old',
      'newer',
      CHAT.id,
    ]);
  });

  test('[CHTRAN-BUS-U12] the family of a chat is it and everyone it delegated, at any level; patch changes what is on disk', () => {
    const transcripts = new TranscriptsRepository(new FsAdapter(root()));
    transcripts.save({ ...CHAT, id: 'lead' });
    transcripts.save({ ...CHAT, id: 'one', parent: 'lead' });
    transcripts.save({ ...CHAT, id: 'two', parent: 'one' });
    transcripts.save({ ...CHAT, id: 'apart' });
    const family = transcripts.family('lead');
    expect(family.ok && family.value.map((chat) => chat.id)).toStrictEqual(['lead', 'one', 'two']);
    expect(transcripts.family('nada').ok).toBe(false);
    transcripts.save({ ...CHAT, id: 'lead', title: 'Renomeado' });
    const patched = transcripts.patch('lead', (chat) => ({ ...chat, lastAt: 'depois' }));
    expect(patched.ok && patched.value).toStrictEqual({
      ...CHAT,
      id: 'lead',
      title: 'Renomeado',
      lastAt: 'depois',
    });
  });
  test('[CHTRAN-BUS-U13] the root of an execution is the agent that got the task: a delegated agent and a subagent climb to it, never to the person', () => {
    const transcripts = new TranscriptsRepository(new FsAdapter(root()));
    transcripts.save({ ...CHAT, id: 'pedido' });
    transcripts.save({ ...CHAT, id: 'polaris', subject: agent('polaris'), parent: 'pedido' });
    transcripts.save({ ...CHAT, id: 'deneb', subject: agent('deneb'), parent: 'polaris' });
    transcripts.save({ ...CHAT, id: 'ajuda', subagent: { caller: 'deneb', label: 'mapa' } });
    expect(transcripts.root('ajuda')).toStrictEqual({
      ok: true,
      value: { ...CHAT, id: 'polaris', subject: agent('polaris'), parent: 'pedido' },
    });
    expect(transcripts.root('deneb')).toStrictEqual(transcripts.root('polaris'));
    expect(transcripts.root('pedido')).toStrictEqual({
      ok: true,
      value: { ...CHAT, id: 'pedido' },
    });
    expect(transcripts.root('nenhum')).toStrictEqual(transcripts.read('nenhum'));
  });

  test('[CHTRAN-BUS-U21] the subagents of some chats are the ones they called, at any level, without the delegated chats or the subagents of others', () => {
    const transcripts = new TranscriptsRepository(new FsAdapter(root()));
    transcripts.save({ ...CHAT, id: 'lead' });
    transcripts.save({ ...CHAT, id: 'one', parent: 'lead' });
    transcripts.save({ ...CHAT, id: 'helper', subagent: { caller: 'lead', label: 'mapa' } });
    transcripts.save({ ...CHAT, id: 'deep', subagent: { caller: 'helper', label: 'parte' } });
    transcripts.save({ ...CHAT, id: 'apart' });
    transcripts.save({ ...CHAT, id: 'other', subagent: { caller: 'apart', label: 'outra' } });
    expect(transcripts.subagents(['lead'])).toStrictEqual({ ok: true, value: ['helper', 'deep'] });
    expect(transcripts.subagents(['nada'])).toStrictEqual({ ok: true, value: [] });
  });

  test('[CHTRAN-BUS-U14] a last line cut in the middle is a cut: an end becomes a failed end, another event an error that names it', () => {
    const dir = root();
    const transcripts = new TranscriptsRepository(new FsAdapter(dir));
    transcripts.save(CHAT);
    const file = join(dir, 'chats/2026-11-26-t1/messages.jsonl');
    writeFileSync(
      file,
      '{"type":"user","at":"a","text":"oi","images":[]}\n{"type":"end","at":"b","ok":tr',
    );
    expect(transcripts.events(CHAT)).toStrictEqual({
      ok: true,
      value: [
        { type: 'user', at: 'a', text: 'oi', images: [] },
        { type: 'end', at: 'b', ok: false },
      ],
    });
    writeFileSync(file, '{"type":"text","at":"c","text":"me');
    transcripts.append(CHAT.id, { type: 'end', at: 'd', ok: true });
    expect(readFileSync(file, 'utf8')).toBe(
      '{"type":"text","at":"c","text":"me\n{"type":"end","at":"d","ok":true}\n',
    );
    expect(transcripts.events(CHAT)).toStrictEqual({
      ok: true,
      value: [
        {
          type: 'error',
          at: 'c',
          message: 'messages.jsonl, linha 1: não é JSON (um evento text cortado).',
        },
        { type: 'end', at: 'd', ok: true },
      ],
    });
  });

  test('[CHTRAN-BUS-U15] the last turn comes from the end of the history, however long it is', () => {
    const dir = root();
    const transcripts = new TranscriptsRepository(new FsAdapter(dir));
    transcripts.save(CHAT);
    expect(transcripts.lastTurn(CHAT)).toStrictEqual({ ok: true, value: [] });
    const old = { type: 'text' as const, at: 'a', text: 'x'.repeat(1000) };
    const user = { type: 'user' as const, at: 'b', text: 'de novo', images: [] };
    const long = { type: 'text' as const, at: 'c', text: 'y'.repeat(300_000) };
    Array.from({ length: 200 }, () => transcripts.append(CHAT.id, old));
    transcripts.append(CHAT.id, user);
    transcripts.append(CHAT.id, long);
    expect(transcripts.lastTurn(CHAT)).toStrictEqual({ ok: true, value: [user, long] });
  });

  test('[CHTRAN-BUS-U16] a history without a user message is the whole turn', () => {
    const dir = root();
    const transcripts = new TranscriptsRepository(new FsAdapter(dir));
    transcripts.save(CHAT);
    const text = { type: 'text' as const, at: 'a', text: 'oi' };
    transcripts.append(CHAT.id, text);
    expect(transcripts.lastTurn(CHAT)).toStrictEqual({ ok: true, value: [text] });
  });

  test('[CHTRAN-BUS-U20] a message sent in the middle of the turn does not open the last turn: it starts at the one that did', () => {
    const dir = root();
    const transcripts = new TranscriptsRepository(new FsAdapter(dir));
    transcripts.save(CHAT);
    const user = { type: 'user' as const, at: 'a', text: 'faça o login', images: [] };
    const tool = { type: 'tool' as const, at: 'b', call: 'c1', name: 'Bash', input: 'ls' };
    const steered = { ...user, at: 'c', text: 'use o banco de testes', steered: true as const };
    [user, tool, steered].forEach((event) => transcripts.append(CHAT.id, event));
    expect(transcripts.lastTurn(CHAT)).toStrictEqual({ ok: true, value: [user, tool, steered] });
  });

  test('[CHTRAN-BUS-U17] the context lives in context.json, never in the chat.md, and reads back with the chat', () => {
    const dir = root();
    const transcripts = new TranscriptsRepository(new FsAdapter(dir));
    transcripts.save(CHAT);
    const chatFile = join(dir, 'chats/2026-11-26-t1/chat.md');
    const before = readFileSync(chatFile, 'utf8');
    const context = { at: 'x', used: 1200, live: true as const };
    expect(transcripts.saveContext(CHAT.id, context)).toStrictEqual({ ok: true, value: context });
    expect(readFileSync(chatFile, 'utf8')).toBe(before);
    expect(
      JSON.parse(readFileSync(join(dir, 'chats/2026-11-26-t1/context.json'), 'utf8')),
    ).toStrictEqual({
      version: 1,
      context,
    });
    expect(transcripts.read(CHAT.id)).toStrictEqual({ ok: true, value: { ...CHAT, context } });
    transcripts.save({ ...CHAT, title: 'Outro', context: { at: 'y', used: 5 } });
    expect(readFileSync(chatFile, 'utf8').includes('used')).toBe(false);
    expect(transcripts.read(CHAT.id)).toStrictEqual({
      ok: true,
      value: { ...CHAT, title: 'Outro', context: { at: 'y', used: 5 } },
    });
  });

  test('[CHTRAN-BUS-U18] a broken chat.md is read from its last good copy, so the chat stays in the list', () => {
    const dir = root();
    const transcripts = new TranscriptsRepository(new FsAdapter(dir));
    transcripts.save(CHAT);
    writeFileSync(join(dir, 'chats/2026-11-26-t1/chat.md'), '---\ntitle: [cortado');
    expect(transcripts.read(CHAT.id)).toStrictEqual({ ok: true, value: CHAT });
    expect(transcripts.list()).toStrictEqual({ ok: true, value: { chats: [CHAT], invalid: [] } });
  });

  test('[CHTRAN-BUS-U19] tells the clients what changed: the chat saved, an event appended, the live context', () => {
    const transport = new RecordedMock();
    const transcripts = new TranscriptsRepository(new FsAdapter(root()), transport);
    transcripts.save(CHAT);
    transcripts.append(CHAT.id, { type: 'user', at: 'a', text: 'oi', images: [] });
    transcripts.saveContext(CHAT.id, { at: 'x', used: 1200 });
    expect(transport.published).toStrictEqual([
      { name: 'chats:changed', data: { id: CHAT.id } },
      { name: 'chats:recorded', data: { id: CHAT.id } },
      { name: 'chats:recorded', data: { id: CHAT.id } },
    ]);
  });
});
