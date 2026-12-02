import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import type { Chat, TurnEvent } from '../../../../shared/schemas/chat.schema';
import type { ChatPull } from '../../../../shared/schemas/metrics.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { IgnoreRepository } from '../repositories/ignore.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { PicturesService } from './pictures.service';
import { RecordService } from './record.service';
import { SpotService } from './spot.service';

const AT = '2026-12-02T03:19:53.638Z';
const PR = 'https://github.com/ana/loja/pull/366';
const CHAT: Chat = {
  id: 'c1',
  title: 'Estética',
  project: '/projetos/loja',
  createdAt: AT,
  runtime: {
    provider: 'codex',
    model: 'gpt-6.2-sol',
    reasoningEffort: 'high',
    approvalPolicy: 'never',
    sandbox: 'workspace-write',
  },
};

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** O histórico de verdade do chat `c1`, acompanhado, com os vínculos pedidos guardados. */
function world(chat: Chat = CHAT) {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-spot-'));
  roots.push(dir);
  const documents = new FsAdapter(dir);
  const transcripts = new TranscriptsRepository(documents);
  transcripts.save(chat);
  const record = new RecordService(
    transcripts,
    new IgnoreRepository(documents),
    new FixedMock(AT),
    new PicturesService(transcripts, documents, new FixedMock(AT)),
  );
  const linked: ChatPull[] = [];
  const spot = new SpotService(record, transcripts, {
    execute: (link) => {
      linked.push(link);
      return ok(link);
    },
  });
  /** Grava os eventos do turno, um a um, como o turno os manda. */
  const emit = (...events: TurnEvent[]): void => {
    events.forEach((event) => spot.execute(chat, { kind: 'event', event }));
  };
  return { linked, spot, emit, transcripts };
}

describe('SpotService', () => {
  test('[CHSPOT-BUS-U01] a gh pr create in the shell links the PR it printed last to the chat, as opened by the agent, and the history is recorded as always', () => {
    const { linked, emit, transcripts } = world();
    emit(
      { type: 'tool', call: 'a', name: 'Bash', input: 'cd /copia && gh pr create --fill' },
      { type: 'tool', call: 'b', name: 'Bash', input: 'ls' },
      { type: 'result', call: 'b', ok: true, summary: 'a.txt', output: '' },
      {
        type: 'result',
        call: 'a',
        ok: true,
        summary: 'Warning: 2 uncommitted changes',
        output: `Warning: see https://github.com/ana/loja/pull/12\n${PR}\n`,
      },
    );
    expect(linked).toStrictEqual([
      { chat: 'c1', project: '/projetos/loja', url: PR, openedByAgent: true },
    ]);
    const events = transcripts.events(CHAT);
    expect(events.ok && events.value.map((event) => event.type)).toStrictEqual([
      'tool',
      'tool',
      'result',
      'result',
    ]);
  });

  test('[CHSPOT-BUS-U02] reading a PR, a failed create or a create without a link link nothing', () => {
    const { linked, emit } = world();
    emit(
      { type: 'tool', call: 'a', name: 'Bash', input: 'gh pr view 366' },
      { type: 'result', call: 'a', ok: true, summary: PR, output: '' },
      { type: 'tool', call: 'b', name: 'Bash', input: 'gh pr create --fill' },
      { type: 'result', call: 'b', ok: false, summary: PR, output: '' },
      { type: 'tool', call: 'c', name: 'Bash', input: 'gh pr create --fill' },
      { type: 'result', call: 'c', ok: true, summary: 'aborted', output: '' },
      { type: 'result', call: 'solto', ok: true, summary: PR, output: '' },
    );
    expect(linked).toStrictEqual([]);
  });

  test('[CHSPOT-BUS-U03] a chat outside a project links nothing', () => {
    const { project: _project, ...loose } = CHAT;
    const { linked, emit } = world(loose);
    emit(
      { type: 'tool', call: 'a', name: 'Bash', input: 'gh pr create --fill' },
      { type: 'result', call: 'a', ok: true, summary: PR, output: '' },
    );
    expect(linked).toStrictEqual([]);
  });
});
