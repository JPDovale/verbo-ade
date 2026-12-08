import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { EntriesRepository } from '../repositories/entries.repository';
import { RecordService } from './record.service';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const AT = '2026-12-08T12:00:00.000Z';
const tokens = { input: { total: 20, cacheRead: 5, cacheWrite: 2 }, output: 4 };
const connection = {
  id: 'claude-casa',
  provider: 'claude-code',
  label: 'Casa',
  auth: 'subscription',
} as const;

const CHAT: Chat = {
  id: 'c1',
  title: 'Oi',
  createdAt: AT,
  runtime: {
    provider: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'high',
    permissionMode: 'default',
    allowedTools: [],
    disallowedTools: [],
  },
};

/** O uso gravado numa pasta privada nova, com o relógio parado em `AT`. */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-tokens-record-'));
  roots.push(dir);
  const entries = new EntriesRepository(new FsAdapter(dir));
  const record = new RecordService(entries, new FixedMock(AT));
  const appended = () => entries.read(['2026-12']);
  return { appended, record };
}

describe('RecordService', () => {
  test('[TKRECS-BUS-U01] records the account, agent, model, project and tokens of the turn', () => {
    const { appended, record } = world();
    const agentChat = {
      ...CHAT,
      subject: { kind: 'agent', slug: 'dev' },
      project: '/p/loja',
    } as const;
    expect(record.execute(agentChat, connection, tokens).ok).toBe(true);
    expect(appended()).toStrictEqual(
      ok([
        {
          at: AT,
          connection: 'claude-casa',
          provider: 'claude-code',
          label: 'Casa',
          agent: 'dev',
          model: 'claude-opus-5-5',
          project: '/p/loja',
          tokens,
        },
      ]),
    );
  });

  test('[TKRECS-BUS-U02] a free chat or a room has no agent, and a chat outside a project has no project', () => {
    const { appended, record } = world();
    record.execute(CHAT, connection, tokens);
    record.execute({ ...CHAT, subject: { kind: 'room', slug: 'time' } }, connection, tokens);
    const read = appended();
    expect(read.ok && read.value.map(({ agent, project }) => [agent, project])).toStrictEqual([
      [null, null],
      [null, null],
    ]);
  });
});
