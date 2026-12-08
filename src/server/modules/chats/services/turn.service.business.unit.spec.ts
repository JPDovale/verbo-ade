import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import type { Ask, Chat } from '../../../../shared/schemas/chat.schema';
import type { Tokens } from '../../../../shared/schemas/tokens.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { RuntimeService } from '../../connections/services/runtime.service';
import { IgnoreRepository } from '../repositories/ignore.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { TurnsRepository } from '../repositories/turns.repository';
import { AskService } from './ask.service';
import { ConverseService } from './converse.service';
import { DeadlineService } from './deadline.service';
import { PicturesService } from './pictures.service';
import { RecordService } from './record.service';
import { StopService } from './stop.service';
import { TurnService } from './turn.service';

const AT = '2026-11-26T12:00:00.000Z';
const CHAT: Chat = {
  id: 'c1',
  title: '',
  createdAt: AT,
  runtime: {
    provider: 'codex',
    model: 'gpt-5.5',
    reasoningEffort: 'high',
    approvalPolicy: 'never',
    sandbox: 'workspace-write',
  },
};
const RUN: Ask = { kind: 'permission', tool: 'Bash', input: 'rm -rf build', reason: 'Limpar' };
const QUIET = { working: [], asking: [], approving: [], unread: [] };
const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-turn-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** O chat `c1` (da conta do Codex) com o turno já ocupado, e o Codex roteirizado. */
function world(script: ConstructorParameters<typeof HarnessMock>[0] = {}) {
  const config = root();
  const documents = new FsAdapter(config);
  const transcripts = new TranscriptsRepository(documents);
  transcripts.save(CHAT);
  const codex = new HarnessMock({ harness: 'codex', ...script });
  const turns = new TurnsRepository();
  turns.start('c1');
  const used: { chat: string; connection: string; tokens: Tokens }[] = [];
  const record = new RecordService(
    transcripts,
    new IgnoreRepository(documents),
    new FixedMock(AT),
    new PicturesService(transcripts, documents, new FixedMock(AT)),
  );
  const turn = new TurnService(
    record,
    new ConverseService(new RuntimeService(new HarnessMock(), codex), undefined, {
      execute: (chat, connection, tokens) => {
        used.push({ chat: chat.id, connection: connection.id, tokens });
        return ok('usage/tokens/2026-11.jsonl');
      },
    }),
    turns,
    new AskService(turns, new DeadlineService()),
  );
  const briefed = {
    chat: CHAT,
    account: {
      connection: { id: 'codex-trabalho', provider: 'codex', label: 'Trabalho', auth: 'api-key' },
      environment: { home: join(config, 'conta'), apiKey: 'sk-1' },
      workspace: config,
      mcp: [],
    },
    brief: { mcp: [] },
  } as const;
  const run = (text: string) => turn.execute(briefed, { id: 'c1', text, images: [] });
  return { config, codex, turns, run, used };
}

function lines(config: string): unknown[] {
  return readFileSync(join(config, 'chats/c1/messages.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
}

describe('TurnService', () => {
  test('[TURN-BUS-U01] the text arriving is kept only in memory, until its block is recorded; the usage is recorded', async () => {
    const release = Promise.withResolvers<void>();
    const { config, turns, run } = world({
      events: [
        { type: 'partial', kind: 'text', text: 'Um' },
        { type: 'partial', kind: 'text', text: 'Um arq' },
      ],
      hold: release.promise,
    });
    const running = run('Liste');
    await vi.waitFor(() => expect(turns.arriving('c1')?.text).toBe('Um arq'));
    release.resolve();
    await running;
    expect(lines(config)).toStrictEqual([
      { type: 'user', at: AT, text: 'Liste', images: [] },
      { type: 'end', at: AT, ok: true },
    ]);
    const done = world({
      events: [
        { type: 'partial', kind: 'text', text: 'Pronto' },
        { type: 'text', text: 'Pronto.' },
        { type: 'usage', used: 1200, limit: 200_000 },
      ],
    });
    await done.run('Oi');
    expect(lines(done.config)).toStrictEqual([
      { type: 'user', at: AT, text: 'Oi', images: [] },
      { type: 'text', at: AT, text: 'Pronto.' },
      { type: 'usage', at: AT, used: 1200, limit: 200_000 },
      { type: 'end', at: AT, ok: true },
    ]);
  });

  test('[TURN-BUS-U02] a request of the turn waits for the answer, which goes to the provider and to the history', async () => {
    const { config, codex, turns, run } = world({ asks: [RUN] });
    const running = run('Limpe');
    await vi.waitFor(() => expect(turns.pending('c1')).toStrictEqual({ id: 'ask-1', ask: RUN }));
    expect(turns.activity()).toStrictEqual({ ...QUIET, asking: ['c1'], approving: ['c1'] });
    expect(turns.answer('c1', 'ask-1', { kind: 'permission', decision: 'always' })).toBe(true);
    expect((await running).ok).toBe(true);
    expect(codex.answers).toStrictEqual([{ kind: 'permission', decision: 'always' }]);
    expect(lines(config).slice(1, 2)).toStrictEqual([
      { type: 'ask', ask: RUN, answer: { kind: 'permission', decision: 'always' }, at: AT },
    ]);
  });

  test('[TURN-BUS-U03] stopping the turn while it asks denies the request', async () => {
    const { config, codex, turns, run } = world({ asks: [RUN] });
    const running = run('Limpe');
    await vi.waitFor(() => expect(turns.pending('c1')).toStrictEqual({ id: 'ask-1', ask: RUN }));
    new StopService(turns).execute('c1');
    await running;
    expect(codex.answers).toStrictEqual([{ kind: 'permission', decision: 'deny' }]);
    expect(lines(config).slice(1, 2)).toStrictEqual([
      { type: 'ask', ask: RUN, answer: { kind: 'permission', decision: 'deny' }, at: AT },
    ]);
  });

  test('[TURN-BUS-U04] the tokens the provider reports go to the usage of the machine, with the chat and its account', async () => {
    const tokens = { input: { total: 30, cacheRead: 10, cacheWrite: null }, output: 5 };
    const measured = world({ tokens });
    const reply = await measured.run('Oi');
    expect(reply.ok && reply.value.tokens).toStrictEqual(tokens);
    expect(measured.used).toStrictEqual([{ chat: 'c1', connection: 'codex-trabalho', tokens }]);
    const silent = world();
    await silent.run('Oi');
    expect(silent.used).toStrictEqual([]);
  });
});
