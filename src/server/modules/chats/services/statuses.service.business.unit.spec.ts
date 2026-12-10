import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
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

/**
 * O agente `lead`, que delegou a `dev` (que chamou o subagente `sub`); o chat livre `free`, que
 * chamou o agente `called` (que não fica com ele) e o subagente `aside` (que fica); e `done`, que
 * terminou um turno sem ser visto.
 */
function world() {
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
  transcripts.save({ ...base, id: 'aside', subagent: { caller: 'free', label: 'testes' } });
  transcripts.save({ ...base, id: 'done' });
  const turns = new TurnsRepository();
  const service = new StatusesService(transcripts, turns);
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
    turns.hold('sub', { kind: 'permission', tool: 'Bash', input: 'ls' });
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
      status: 'unread',
      busy: false,
      blocked: null,
      lastAt: '2026-11-26T10:00:00.000Z',
    });
  });

  test('[STAT4-BUS-U03] a question waits for an answer, and a finished turn not seen is unread', () => {
    const { turns, service } = world();
    turns.start('free');
    turns.hold('free', { kind: 'questions', questions: [] });
    turns.start('called');
    turns.finish('called');
    const statuses = statusesOf(service);
    expect(statuses && [statuses['free']?.status, statuses['called']?.status]).toStrictEqual([
      'question',
      'unread',
    ]);
  });

  test('[STAT4-BUS-U04] a delegated agent that finishes marks nothing unread, neither on it nor on the orchestrator', () => {
    const { turns, service } = world();
    turns.start('dev');
    turns.finish('dev');
    const statuses = statusesOf(service);
    expect(statuses && [statuses['dev']?.status, statuses['lead']?.status]).toStrictEqual([
      'read',
      'read',
    ]);
  });

  test('[STAT4-BUS-U05] a subagent that finishes marks nothing unread on the way up', () => {
    const { turns, service } = world();
    turns.start('sub');
    turns.finish('sub');
    const statuses = statusesOf(service);
    expect(
      statuses && [statuses['sub']?.status, statuses['dev']?.status, statuses['lead']?.status],
    ).toStrictEqual(['read', 'read', 'read']);
  });

  test('[STAT4-BUS-U06] the orchestrator that finishes unseen is unread', () => {
    const { turns, service } = world();
    turns.start('lead');
    turns.finish('lead');
    const statuses = statusesOf(service);
    expect(statuses && statuses['lead']).toStrictEqual({
      status: 'unread',
      busy: false,
      blocked: null,
      lastAt: '2026-11-26T11:30:00.000Z',
    });
  });

  test('[STAT4-BUS-U07] the orchestrator done while a delegate works is working, and unread once the last one finishes', () => {
    const { turns, service } = world();
    turns.start('lead');
    turns.start('dev');
    turns.finish('lead');
    const working = statusesOf(service);
    expect(working && [working['lead']?.status, working['dev']?.status]).toStrictEqual([
      'working',
      'working',
    ]);
    turns.finish('dev');
    const done = statusesOf(service);
    expect(done && [done['lead']?.status, done['dev']?.status]).toStrictEqual(['unread', 'read']);
  });

  test('[STAT4-BUS-U08] the orchestrator already seen stays read when a delegate finishes after it', () => {
    const { turns, service } = world();
    turns.start('lead');
    turns.start('dev');
    turns.finish('lead');
    turns.seen('lead');
    turns.finish('dev');
    const statuses = statusesOf(service);
    expect(statuses && [statuses['lead']?.status, statuses['dev']?.status]).toStrictEqual([
      'read',
      'read',
    ]);
  });

  test('[STAT4-BUS-U09] a free chat is not unread when its subagent finishes, only when it finishes itself', () => {
    const { turns, service } = world();
    turns.start('aside');
    turns.finish('aside');
    const helped = statusesOf(service);
    expect(helped && [helped['free']?.status, helped['aside']?.status]).toStrictEqual([
      'read',
      'read',
    ]);
    turns.start('free');
    turns.finish('free');
    const done = statusesOf(service);
    expect(done && [done['free']?.status, done['aside']?.status]).toStrictEqual(['unread', 'read']);
  });

  test('[STAT4-BUS-U10] a delegate waiting for an approval shows it on itself and on the orchestrator', () => {
    const { turns, service } = world();
    turns.start('dev');
    turns.hold('dev', { kind: 'permission', tool: 'Bash', input: 'ls' });
    const statuses = statusesOf(service);
    expect(statuses && [statuses['dev']?.status, statuses['lead']?.status]).toStrictEqual([
      'approval',
      'approval',
    ]);
  });
});
