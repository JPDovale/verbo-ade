import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import type { Chat, ChatEvent } from '../../../../shared/schemas/chat.schema';
import { ScriptedMock as ClaudeMock } from '../../../shared/providers/claude-code/mocks/scripted.mock';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { ScriptedMock as CodexMock } from '../../../shared/providers/codex/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { McpsRepository } from '../../connections/repositories/mcps.repository';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { AccountService } from '../../connections/services/account.service';
import { RuntimeService } from '../../connections/services/runtime.service';
import { PlansRepository } from '../../rooms/repositories/plans.repository';
import { IgnoreRepository } from '../repositories/ignore.repository';
import { LinksRepository } from '../repositories/links.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { TurnsRepository } from '../repositories/turns.repository';
import { BriefService } from './brief.service';
import { DelegateService } from './delegate.service';
import { CreateService } from './create.service';
import { LineupService } from './lineup.service';
import { PicturesService } from './pictures.service';
import { RecordService } from './record.service';
import { RecoverService } from './recover.service';
import { ResolveService } from './resolve.service';
import { RetargetService } from './retarget.service';
import { SendService } from './send.service';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { PeopleRepository } from '../../projects/repositories/people.repository';
import { CastService } from '../../projects/services/cast.service';
import { MineService } from '../../projects/services/mine.service';
import { PersonService } from '../../projects/services/person.service';

const CODEX = {
  provider: 'codex' as const,
  model: 'gpt-5.5',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};

const AT = '2026-11-26T12:00:00.000Z';

/** O que o provedor recebe ao retomar um turno interrompido na mesma sessão. */
const CONTINUE =
  'Your previous turn was interrupted because the Verbo server stopped (for example, the machine ' +
  'restarted). Continue the task from where you stopped. Check the current state first and do not ' +
  'redo work that is already done.';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-recover-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

type CodexScript = ConstructorParameters<typeof CodexMock>[0];

/** Um chat no histórico: o `chat.md`, a conta dele nesta máquina e os eventos que já tem. */
interface Seed {
  readonly chat: Chat;
  readonly link: string | null;
  readonly events: readonly ChatEvent[];
}

/** Um chat do Codex ligado à conta `codex-trabalho` (ou com o que mudar). */
function seed(id: string, events: readonly ChatEvent[], change: Partial<Seed> = {}): Seed {
  return {
    chat: { id, title: 'Liste', runtime: CODEX, createdAt: AT },
    link: 'codex-trabalho',
    events,
    ...change,
  };
}

/** O servidor subindo com os chats dados, a conta `codex-trabalho` e o Codex roteirizado. */
function world(
  seeds: readonly Seed[],
  script: CodexScript = {},
  failures: Readonly<Record<string, AppError>> = {},
) {
  const config = root();
  const secret = root();
  const registry = new RegistryRepository(new FsAdapter(secret));
  registry.add({ id: 'codex-trabalho', provider: 'codex', label: 'Trabalho', auth: 'api-key' });
  const transcripts = new TranscriptsRepository(new FsAdapter(config));
  const links = new LinksRepository(new FsAdapter(secret));
  seeds.forEach(({ chat, link, events }) => {
    transcripts.save(chat);
    links.link(chat.id, link);
    events.forEach((event) => transcripts.append(chat.id, event));
  });
  const codex = new CodexMock(script);
  const turns = new TurnsRepository();
  const accounts = new AccountService(
    registry,
    new MemoryMock({ 'codex-trabalho': 'sk-1' }),
    new FsAdapter(secret),
    new McpsRepository(new MemoryMock({})),
  );
  const documents = new FaultyMock(new FsAdapter(config), failures);
  const record = new RecordService(
    new TranscriptsRepository(documents),
    new IgnoreRepository(documents),
    new FixedMock(AT),
    new PicturesService(new TranscriptsRepository(documents), documents, new FixedMock(AT)),
  );
  const send = new SendService(
    new BriefService(
      new ResolveService(
        transcripts,
        links,
        accounts,
        new RetargetService(transcripts, links, registry, new FixedMock(AT)),
      ),
      new PlansRepository(new FsAdapter(config), new FsAdapter('/')),
      new DelegateService(
        new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')),
        new PlansRepository(new FsAdapter(config), new FsAdapter('/')),
        new CreateService(
          transcripts,
          links,
          new FixedMock(),
          new LineupService(
            new PlansRepository(new FsAdapter(config), new FsAdapter('/')),
            new BindingsRepository(new FsAdapter(secret)),
            registry,
            new CastService(
              new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')),
              new MineService(
                new PersonService(new GitMock([])),
                new PeopleRepository(new FsAdapter('/')),
              ),
            ),
          ),
        ),
        transcripts,
      ),
      new CastService(
        new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')),
        new MineService(
          new PersonService(new GitMock([])),
          new PeopleRepository(new FsAdapter('/')),
        ),
      ),
    ),
    record,
    new RuntimeService(new ClaudeMock(), codex),
    turns,
  );
  const recover = new RecoverService(transcripts, turns, record, send);
  return { config, codex, turns, transcripts, recover };
}

/** O histórico de um chat, linha a linha. */
function lines(config: string, id: string): unknown[] {
  return readFileSync(join(config, `chats/${id}/messages.jsonl`), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
}

const ASKED = { type: 'user' as const, at: AT, text: 'Liste', images: [] };
const HALF = { type: 'text' as const, at: AT, text: 'Olhando…' };

describe('RecoverService', () => {
  test('[RECOVE-BUS-U01] an interrupted turn with a session is resumed, asking the provider to continue', async () => {
    const { config, codex, turns, recover } = world(
      [
        seed('c1', [ASKED, HALF], {
          chat: { id: 'c1', title: 'Liste', runtime: CODEX, createdAt: AT, session: 'th-0' },
        }),
      ],
      {
        events: [{ type: 'text', text: 'Pronto.' }],
        outcome: { ok: true, value: { session: 'th-0', ok: true } },
      },
    );
    expect(recover.execute()).toStrictEqual({
      ok: true,
      value: { resumed: ['c1'], abandoned: [] },
    });
    expect(turns.isRunning('c1')).toBe(true);
    await vi.waitFor(() => expect(turns.isRunning('c1')).toBe(false));
    expect(lines(config, 'c1')).toStrictEqual([
      { type: 'user', at: AT, text: 'Liste', images: [] },
      { type: 'text', at: AT, text: 'Olhando…' },
      { type: 'resume', at: AT },
      { type: 'text', at: AT, text: 'Pronto.' },
      { type: 'end', at: AT, ok: true },
    ]);
    expect(codex.calls.map((call) => [call.turn?.prompt, call.turn?.session])).toStrictEqual([
      [CONTINUE, 'th-0'],
    ]);
  });

  test('[RECOVE-BUS-U02] an interrupted turn without a session sends the original text again', async () => {
    const { config, codex, turns, transcripts, recover } = world([seed('c1', [ASKED])], {
      outcome: { ok: true, value: { session: 'th-5', ok: true } },
    });
    expect(recover.execute()).toStrictEqual({
      ok: true,
      value: { resumed: ['c1'], abandoned: [] },
    });
    await vi.waitFor(() => expect(turns.isRunning('c1')).toBe(false));
    expect(lines(config, 'c1')).toStrictEqual([
      { type: 'user', at: AT, text: 'Liste', images: [] },
      { type: 'resume', at: AT },
      { type: 'end', at: AT, ok: true },
    ]);
    expect(codex.calls.map((call) => [call.turn?.prompt, call.turn?.session])).toStrictEqual([
      ['Liste', undefined],
    ]);
    expect(transcripts.read('c1')).toStrictEqual({
      ok: true,
      value: { id: 'c1', title: 'Liste', runtime: CODEX, createdAt: AT, session: 'th-5' },
    });
  });

  test('[RECOVE-BUS-U03] a finished turn and a chat with no messages are left alone', () => {
    const { config, codex, turns, recover } = world([
      seed('c1', [ASKED, { type: 'end', at: AT, ok: true }]),
      seed('c2', []),
    ]);
    expect(recover.execute()).toStrictEqual({ ok: true, value: { resumed: [], abandoned: [] } });
    expect(turns.isRunning('c1')).toBe(false);
    expect(turns.isRunning('c2')).toBe(false);
    expect(codex.calls).toStrictEqual([]);
    expect(lines(config, 'c1')).toStrictEqual([
      { type: 'user', at: AT, text: 'Liste', images: [] },
      { type: 'end', at: AT, ok: true },
    ]);
  });

  test('[RECOVE-BUS-U04] a chat whose turn is running is skipped', () => {
    const { config, codex, turns, recover } = world([seed('c1', [ASKED])]);
    expect(turns.start('c1')).toBe(true);
    expect(recover.execute()).toStrictEqual({ ok: true, value: { resumed: [], abandoned: [] } });
    expect(codex.calls).toStrictEqual([]);
    expect(lines(config, 'c1')).toStrictEqual([
      { type: 'user', at: AT, text: 'Liste', images: [] },
    ]);
  });

  test('[RECOVE-BUS-U05] a turn already resumed 3 times is closed with an error and an unsuccessful end', () => {
    const resume = { type: 'resume' as const, at: AT };
    const { config, codex, turns, recover } = world([
      seed('c1', [ASKED, resume, HALF, resume, resume]),
    ]);
    expect(recover.execute()).toStrictEqual({
      ok: true,
      value: { resumed: [], abandoned: ['c1'] },
    });
    expect(turns.isRunning('c1')).toBe(false);
    expect(codex.calls).toStrictEqual([]);
    expect(lines(config, 'c1').slice(5)).toStrictEqual([
      {
        type: 'error',
        at: AT,
        message:
          'O turno foi interrompido e retomado 3 vezes: ele foi encerrado. Mande uma mensagem para continuar.',
      },
      { type: 'end', at: AT, ok: false },
    ]);
  });

  test('[RECOVE-BUS-U06] a turn resumed twice is resumed once more, and the older resumes before the user message do not count', async () => {
    const resume = { type: 'resume' as const, at: AT };
    const ended = { type: 'end' as const, at: AT, ok: true };
    const { config, turns, recover } = world([
      seed('c1', [ASKED, resume, resume, resume, ended, ASKED, resume, resume]),
    ]);
    expect(recover.execute()).toStrictEqual({
      ok: true,
      value: { resumed: ['c1'], abandoned: [] },
    });
    await vi.waitFor(() => expect(turns.isRunning('c1')).toBe(false));
    expect(lines(config, 'c1').slice(8)).toStrictEqual([
      { type: 'resume', at: AT },
      { type: 'end', at: AT, ok: true },
    ]);
  });

  test('[RECOVE-BUS-U07] a resume that cannot even start closes the turn with the reason, so it is not retried', async () => {
    const { config, codex, recover } = world([seed('c1', [ASKED], { link: null })]);
    expect(recover.execute()).toStrictEqual({
      ok: true,
      value: { resumed: ['c1'], abandoned: [] },
    });
    await vi.waitFor(() =>
      expect(lines(config, 'c1')).toStrictEqual([
        { type: 'user', at: AT, text: 'Liste', images: [] },
        {
          type: 'error',
          at: AT,
          message:
            'Não deu para retomar o turno: O chat c1 não tem conta nesta máquina: escolha uma conta do codex.',
        },
        { type: 'end', at: AT, ok: false },
      ]),
    );
    expect(codex.calls).toStrictEqual([]);
    expect(recover.execute()).toStrictEqual({ ok: true, value: { resumed: [], abandoned: [] } });
  });

  test('[RECOVE-BUS-U08] a resumed turn that fails after it started is not closed again', async () => {
    const broken = { code: 'io-failed', message: 'disco cheio' };
    const { config, turns, recover } = world(
      [seed('c1', [ASKED])],
      { events: [{ type: 'result', call: 'c', ok: true, summary: '', output: 'muito' }] },
      { 'chats/c1/outputs/t1-c.log': broken },
    );
    expect(recover.execute()).toStrictEqual({
      ok: true,
      value: { resumed: ['c1'], abandoned: [] },
    });
    await vi.waitFor(() => expect(turns.isRunning('c1')).toBe(false));
    expect(lines(config, 'c1')).toStrictEqual([
      { type: 'user', at: AT, text: 'Liste', images: [] },
      { type: 'resume', at: AT },
      { type: 'end', at: AT, ok: false },
    ]);
  });
});
