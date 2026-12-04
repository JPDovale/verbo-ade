import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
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
          'chats/x/chat.md: runtime: Invalid input: expected object, received undefined; createdAt: Invalid input: expected string, received undefined; (raiz): Unrecognized key: "provider"',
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
});
