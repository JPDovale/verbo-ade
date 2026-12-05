import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import type { PullView } from '../../../../shared/schemas/metrics.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { TurnsRepository } from '../repositories/turns.repository';
import { StatusesService } from './statuses.service';

const RUNTIME = {
  provider: 'harness',
  model: 'large',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function pull(chat: string, verdict: PullView['verdict']): PullView {
  return {
    chat,
    project: '/p',
    url: 'https://github.com/a/b/pull/1',
    openedByAgent: true,
    verdict,
    events: [],
  };
}

/**
 * O agente `lead`, que delegou a `dev` (que chamou o subagente `sub`); o chat livre `free`, que
 * chamou o agente `called` (que não fica com ele); e `done`, concluído.
 */
function world(pulls: readonly PullView[] = []) {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-statuses-'));
  roots.push(dir);
  const transcripts = new TranscriptsRepository(new FsAdapter(dir));
  const base = { title: 'Oi', runtime: RUNTIME, createdAt: '2026-11-26T10:00:00.000Z' };
  const agent = { kind: 'agent', slug: 'dev' } as const;
  transcripts.save({ ...base, id: 'lead', subject: agent, lastAt: '2026-11-26T11:00:00.000Z' });
  transcripts.save({
    ...base,
    id: 'dev',
    subject: agent,
    parent: 'lead',
    lastAt: '2026-11-26T11:30:00.000Z',
  });
  transcripts.save({ ...base, id: 'sub', subagent: { caller: 'dev', label: 'busca' } });
  transcripts.save({ ...base, id: 'free' });
  transcripts.save({ ...base, id: 'called', subject: agent, parent: 'free' });
  transcripts.save({ ...base, id: 'done', concludedAt: '2026-11-26T10:30:00.000Z' });
  const turns = new TurnsRepository();
  const service = new StatusesService(transcripts, turns, {
    execute: () => ok({ pulls: [...pulls] }),
  });
  return { turns, service };
}

function statusesOf(service: StatusesService) {
  const answer = service.execute();
  return answer.ok && Object.fromEntries(answer.value.chats.map(({ id, ...rest }) => [id, rest]));
}

describe('StatusesService', () => {
  test('[STAT4-BUS-U01] a conversation takes the most pressing state of its members', () => {
    const { turns, service } = world();
    turns.start('sub');
    void turns.ask('sub', { kind: 'permission', tool: 'Bash', input: 'ls' });
    turns.start('called');
    turns.start('done');
    turns.finish('done');
    const statuses = statusesOf(service);
    expect(statuses && statuses['lead']).toStrictEqual({
      status: 'approval',
      busy: true,
      blocked: 'busy',
      lastAt: '2026-11-26T11:30:00.000Z',
    });
    expect(statuses && [statuses['free']?.status, statuses['called']?.status]).toStrictEqual([
      'read',
      'working',
    ]);
    expect(statuses && statuses['done']).toStrictEqual({
      status: 'concluded',
      busy: false,
      blocked: null,
      lastAt: '2026-11-26T10:00:00.000Z',
    });
  });

  test('[STAT4-BUS-U02] an open pull of a member blocks the archive; a merged one does not', () => {
    const { service } = world([pull('sub', 'open'), pull('free', 'observing')]);
    const statuses = statusesOf(service);
    expect(statuses && [statuses['lead']?.blocked, statuses['free']?.blocked]).toStrictEqual([
      'open-pull',
      null,
    ]);
  });

  test('[STAT4-BUS-U03] a question waits for an answer, and a finished turn not seen is unread', () => {
    const { turns, service } = world();
    turns.start('free');
    void turns.ask('free', { kind: 'questions', questions: [] });
    turns.start('called');
    turns.finish('called');
    const statuses = statusesOf(service);
    expect(statuses && [statuses['free']?.status, statuses['called']?.status]).toStrictEqual([
      'question',
      'unread',
    ]);
  });
});
