import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { TurnEvent, TurnOutcome } from '../../../../shared/schemas/chat.schema';
import { ScriptedMock as ClaudeMock } from '../../../shared/providers/claude-code/mocks/scripted.mock';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { ScriptedMock as CodexMock } from '../../../shared/providers/codex/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { AccountService } from '../../connections/services/account.service';
import { RuntimeService } from '../../connections/services/runtime.service';
import { IgnoreRepository } from '../repositories/ignore.repository';
import { LinksRepository } from '../repositories/links.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { TurnsRepository } from '../repositories/turns.repository';
import { RecordService } from './record.service';
import { ResolveService } from './resolve.service';
import { SendService } from './send.service';

const CODEX = {
  provider: 'codex' as const,
  model: 'gpt-5.5',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'imago-send-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const AT = '2026-11-26T12:00:00.000Z';

interface Script {
  readonly events?: readonly TurnEvent[];
  readonly outcome?: Result<TurnOutcome, AppError>;
  readonly hold?: Promise<void>;
}

/** Um chat do Codex (`c1`) ligado à conta `codex-trabalho`, com o Codex roteirizado. */
function world(script: Script = {}, failures: Readonly<Record<string, AppError>> = {}) {
  const config = root();
  const secret = root();
  const registry = new RegistryRepository(new FsAdapter(secret));
  registry.add({ id: 'codex-trabalho', provider: 'codex', label: 'Trabalho', auth: 'api-key' });
  registry.add({ id: 'claude-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' });
  const transcripts = new TranscriptsRepository(new FsAdapter(config));
  transcripts.save({ id: 'c1', title: '', runtime: CODEX, createdAt: AT });
  const links = new LinksRepository(new FsAdapter(secret));
  links.link('c1', 'codex-trabalho');
  const codex = new CodexMock(script);
  const turns = new TurnsRepository();
  const accounts = new AccountService(
    registry,
    new MemoryMock({ 'codex-trabalho': 'sk-1' }),
    new FsAdapter(secret),
  );
  const faulty = new FaultyMock(new FsAdapter(config), failures);
  const send = new SendService(
    new ResolveService(transcripts, links, accounts),
    new RecordService(
      new TranscriptsRepository(faulty),
      new IgnoreRepository(faulty),
      new FixedMock(AT),
    ),
    new RuntimeService(new ClaudeMock(), codex),
    turns,
  );
  return { config, secret, codex, turns, links, transcripts, send };
}

function lines(config: string): unknown[] {
  return readFileSync(join(config, 'chats/c1/messages.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
}

describe('SendService', () => {
  test('[CHSNDS-BUS-U01] runs the turn on the account of the chat and records every event', async () => {
    const { config, secret, codex, transcripts, send } = world({
      events: [
        { type: 'tool', call: 'c', name: 'command', input: 'ls' },
        { type: 'result', call: 'c', ok: true, summary: 'a.txt', output: 'a.txt\n' },
        { type: 'text', text: 'Um arquivo.' },
      ],
      outcome: ok({ session: 'th-1', ok: true }),
    });
    const image = { name: 'a.png', mediaType: 'image/png' as const, data: 'iVBORw0K' };
    expect(await send.execute({ id: 'c1', text: 'Liste', images: [image] })).toStrictEqual({
      ok: true,
      value: { id: 'c1', ok: true },
    });
    expect(codex.calls).toStrictEqual([
      {
        method: 'converse',
        account: { home: join(secret, 'connections/codex-trabalho/home'), apiKey: 'sk-1' },
        turn: {
          prompt: 'Liste',
          images: [
            {
              path: `${join(config, 'chats/c1/attachments')}/t1.png`,
              mediaType: 'image/png',
              data: 'iVBORw0K',
            },
          ],
          cwd: join(secret, 'connections/codex-trabalho/workspace'),
          runtime: CODEX,
          session: undefined,
        },
      },
    ]);
    expect(lines(config)).toStrictEqual([
      { type: 'user', at: AT, text: 'Liste', images: ['attachments/t1.png'] },
      { type: 'tool', at: AT, call: 'c', name: 'command', input: 'ls' },
      { type: 'result', at: AT, call: 'c', ok: true, summary: 'a.txt', output: 'outputs/t2-c.log' },
      { type: 'text', at: AT, text: 'Um arquivo.' },
      { type: 'end', at: AT, ok: true },
    ]);
    expect(transcripts.read('c1')).toStrictEqual({
      ok: true,
      value: {
        id: 'c1',
        title: 'Liste',
        runtime: CODEX,
        createdAt: AT,
        session: 'th-1',
      },
    });
  });

  test('[CHSNDS-BUS-U02] a provider that fails is recorded as an error and an unsuccessful end', async () => {
    const { config, send } = world({
      outcome: fail({ code: 'converse-failed', message: 'O Codex parou: sem rede' }),
    });
    expect(await send.execute({ id: 'c1', text: 'oi', images: [] })).toStrictEqual({
      ok: true,
      value: { id: 'c1', ok: false },
    });
    expect(lines(config).slice(1)).toStrictEqual([
      { type: 'error', at: AT, message: 'O Codex parou: sem rede' },
      { type: 'end', at: AT, ok: false },
    ]);
  });

  test('[CHSNDS-BUS-U03] while the turn runs the chat is busy, and stopping reaches the provider', async () => {
    const release = Promise.withResolvers<void>();
    const { codex, turns, send } = world({ hold: release.promise });
    const running = send.execute({ id: 'c1', text: 'oi', images: [] });
    expect(turns.isRunning('c1')).toBe(true);
    expect(await send.execute({ id: 'c1', text: 'de novo', images: [] })).toStrictEqual({
      ok: false,
      error: { code: 'busy', message: 'Este chat já está respondendo: espere ou interrompa.' },
    });
    expect(turns.stop('c1')).toBe(true);
    expect(codex.stops).toBe(1);
    release.resolve();
    expect(await running).toStrictEqual({ ok: true, value: { id: 'c1', ok: true } });
    expect(turns.isRunning('c1')).toBe(false);
  });

  test('[CHSNDS-BUS-U04] an empty message is refused before anything runs', async () => {
    const { codex, send } = world();
    expect(await send.execute({ id: 'c1', text: '  ', images: [] })).toStrictEqual({
      ok: false,
      error: { code: 'empty-message', message: 'Escreva uma mensagem ou anexe uma imagem.' },
    });
    expect(codex.calls).toStrictEqual([]);
  });

  test('[CHSNDS-BUS-U05] a chat that cannot be resolved does not run', async () => {
    const { codex, links, send } = world();
    links.link('c1', null);
    expect(await send.execute({ id: 'c1', text: 'oi', images: [] })).toStrictEqual({
      ok: false,
      error: {
        code: 'unlinked',
        message: 'O chat c1 não tem conta nesta máquina: escolha uma conta do codex.',
      },
    });
    expect(codex.calls).toStrictEqual([]);
  });

  test('[CHSNDS-BUS-U06] a history that cannot be written fails, and the chat is free again', async () => {
    const broken = { code: 'io-failed', message: 'disco cheio' };
    const { turns, send } = world({}, { 'chats/c1/messages.jsonl': broken });
    expect(await send.execute({ id: 'c1', text: 'oi', images: [] })).toStrictEqual({
      ok: false,
      error: broken,
    });
    expect(turns.isRunning('c1')).toBe(false);
  });

  test('[CHSNDS-BUS-U07] an event that cannot be written fails the turn after it ends', async () => {
    const broken = { code: 'io-failed', message: 'disco cheio' };
    const { config, send } = world(
      {
        events: [
          { type: 'result', call: 'c', ok: true, summary: '', output: 'muito' },
          { type: 'text', text: 'fim' },
        ],
      },
      { 'chats/c1/outputs/t1-c.log': broken },
    );
    expect(await send.execute({ id: 'c1', text: 'oi', images: [] })).toStrictEqual({
      ok: false,
      error: broken,
    });
    expect(lines(config).slice(1)).toStrictEqual([
      { type: 'text', at: AT, text: 'fim' },
      { type: 'end', at: AT, ok: false },
    ]);
  });
});
