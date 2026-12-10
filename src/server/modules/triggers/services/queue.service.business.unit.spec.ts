import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ScriptedMock as GithubMock } from '../../../shared/providers/code-host/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { TranscriptsRepository } from '../../chats/repositories/transcripts.repository';
import { TurnsRepository } from '../../chats/repositories/turns.repository';
import { AccountsRepository } from '../../code-host/repositories/accounts.repository';
import { StateRepository } from '../repositories/state.repository';
import { QueueService } from './queue.service';
import { RunsService } from './runs.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-triggers-queue-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** O pull request mais antigo aberto em ana/loja e um mais novo (a hospedagem os dá nessa ordem). */
const OLDEST = {
  number: 12,
  title: 'Busca por placa',
  url: 'https://github.com/ana/loja/pull/12',
  draft: false,
  created: '2026-11-28T10:00:00Z',
  branch: 'ana/busca',
  base: 'main',
  commit: 'abc123',
  ref: 'refs/pull/12/head',
  fork: false,
};
const NEWER = { ...OLDEST, number: 13, commit: 'def456', ref: 'refs/pull/13/head' };

type Script = ConstructorParameters<typeof GithubMock>[0];

/** As contas do GitHub desta máquina: a `maria` (que não revisa) e a `ana`. */
const MARIA = { id: 'maria', login: 'maria' };
const ANA = { id: 'ana-github', login: 'Ana' };

/** O gatilho da fila de /repo/loja, revisado pela `ana` ou pelo `bot`. */
const QUEUED = { project: '/repo/loja', slug: 'prs', reviewers: ['ana', 'bot'] };

/** Uma execução que revisou o pull request 12 no commit dado, com o chat dado. */
function runOf(commit: string, chat: string) {
  const pull = { number: 12, title: OLDEST.title, url: OLDEST.url, commit };
  return {
    scheduled: '2026-12-01T09:00:00.000Z',
    at: '2026-12-01T09:00:00.000Z',
    late: false,
    manual: false,
    pull,
    chat,
  };
}

/** O chat de uma revisão do pull request 12, com o commit que a conversa tem agora. */
function chatOf(id: string, commit: string): Chat {
  return {
    id,
    title: '',
    runtime: {
      provider: 'claude-code',
      model: 'claude-opus-5-5',
      effort: 'high',
      permissionMode: 'acceptEdits',
      allowedTools: [],
      disallowedTools: [],
    },
    createdAt: '2026-12-01T09:00:00.000Z',
    project: '/repo/loja',
    review: { repository: 'ana/loja', number: 12, commit, login: 'Ana' },
  };
}

/** A fila com o roteiro dado da hospedagem, as contas dela nesta máquina, as execuções e os chats. */
function world(script: Script, signed: readonly (typeof ANA)[] = [MARIA, ANA]) {
  const secret = folder();
  const github = new GithubMock(script);
  const accounts = new AccountsRepository(new FsAdapter(secret), github);
  signed.forEach((account) => accounts.put(account));
  const state = new StateRepository(new FsAdapter(secret));
  const transcripts = new TranscriptsRepository(new FsAdapter(folder()));
  const runs = new RunsService(state, new TurnsRepository());
  const queue = new QueueService(accounts, github, runs, transcripts);
  return { secret, github, state, transcripts, queue };
}

describe('QueueService', () => {
  test('[TGQUEU-BUS-U01] the turn is the oldest open pull request of the origin repository, seen by the account that reviews', async () => {
    const w = world({ pulls: [{ ok: true, value: [OLDEST, NEWER] }] });
    expect(await w.queue.execute(QUEUED)).toStrictEqual({
      ok: true,
      value: { pull: OLDEST, repository: 'ana/loja', login: 'Ana' },
    });
    expect(w.github.calls).toStrictEqual([
      { method: 'checkout', folder: '/repo/loja' },
      { method: 'pulls', home: join(w.secret, 'github', 'ana-github'), repository: 'ana/loja' },
    ]);
  });

  test('[TGQUEU-BUS-U02] with no open pull request there is no turn', async () => {
    const w = world({ pulls: [{ ok: true, value: [] }] });
    expect(await w.queue.execute(QUEUED)).toStrictEqual({
      ok: true,
      value: null,
    });
  });

  test('[TGQUEU-BUS-U03] without an account among the reviewers on this machine the queue does not move here', async () => {
    const w = world({}, [MARIA]);
    expect(await w.queue.execute(QUEUED)).toStrictEqual({
      ok: false,
      error: {
        code: 'no-reviewer',
        message:
          'Nenhuma conta do GitHub desta máquina revisa este projeto: conecte uma de ana, bot.',
      },
    });
    expect(w.github.calls).toStrictEqual([]);
  });

  test('[TGQUEU-BUS-U04] an origin outside the code host is refused before reading anything', async () => {
    const checkout = { branch: 'main', origin: 'https://gitlab.com/ana/loja.git', dirty: [] };
    const w = world({ checkout: { ok: true, value: checkout } });
    expect(await w.queue.execute(QUEUED)).toStrictEqual({
      ok: false,
      error: {
        code: 'not-code-host',
        message:
          'O origin desta pasta (https://gitlab.com/ana/loja.git) não é um repositório do GitHub.',
      },
    });
    expect(w.github.calls).toStrictEqual([{ method: 'checkout', folder: '/repo/loja' }]);
  });

  test('[TGQUEU-BUS-U05] a failed reading of the pull requests is the error of the queue', async () => {
    const failure = { code: 'pulls-failed', message: 'sem rede' };
    const w = world({ pulls: [{ ok: false, error: failure }] });
    expect(await w.queue.execute(QUEUED)).toStrictEqual({
      ok: false,
      error: failure,
    });
  });

  test('[TGQUEU-BUS-U06] a commit already reviewed is passed over, and a draft is a turn like the others', async () => {
    const draft = { ...NEWER, draft: true };
    const w = world({ pulls: [{ ok: true, value: [OLDEST, draft] }] });
    w.state.record('/repo/loja', 'prs', runOf('abc123', 'c1'));
    expect(await w.queue.execute(QUEUED)).toStrictEqual({
      ok: true,
      value: { pull: draft, repository: 'ana/loja', login: 'Ana' },
    });
  });

  test('[TGQUEU-BUS-U07] the commit the conversation of a review already has (one the agent pushed) counts as reviewed', async () => {
    const w = world({ pulls: [{ ok: true, value: [OLDEST, NEWER] }] });
    w.state.record('/repo/loja', 'prs', runOf('abc000', 'c1'));
    w.transcripts.save(chatOf('c1', 'abc123'));
    expect(await w.queue.execute(QUEUED)).toStrictEqual({
      ok: true,
      value: { pull: NEWER, repository: 'ana/loja', login: 'Ana' },
    });
  });

  test('[TGQUEU-BUS-U08] a new commit on a reviewed pull request is its turn again, before the newer ones', async () => {
    const w = world({ pulls: [{ ok: true, value: [OLDEST, NEWER] }] });
    w.state.record('/repo/loja', 'prs', runOf('abc000', 'c1'));
    w.transcripts.save(chatOf('c1', 'abc000'));
    expect(await w.queue.execute(QUEUED)).toStrictEqual({
      ok: true,
      value: { pull: OLDEST, repository: 'ana/loja', login: 'Ana' },
    });
  });

  test('[TGQUEU-BUS-U09] with every open one reviewed there is no turn; by hand, the oldest open one again', async () => {
    const w = world({ pulls: [{ ok: true, value: [OLDEST] }] });
    w.state.record('/repo/loja', 'prs', runOf('abc123', 'c1'));
    expect(await w.queue.execute(QUEUED)).toStrictEqual({ ok: true, value: null });
    expect(await w.queue.execute(QUEUED, true)).toStrictEqual({
      ok: true,
      value: { pull: OLDEST, repository: 'ana/loja', login: 'Ana' },
    });
  });

  test('[TGQUEU-BUS-U10] with bases, a pull request into another branch is not a turn, not even by hand', async () => {
    const dev = { ...OLDEST, base: 'dev' };
    const features = { ...NEWER, base: 'features' };
    const w = world({
      pulls: [
        { ok: true, value: [dev, features] },
        { ok: true, value: [dev] },
      ],
    });
    const only = { ...QUEUED, bases: ['features'] };
    expect(await w.queue.execute(only)).toStrictEqual({
      ok: true,
      value: { pull: features, repository: 'ana/loja', login: 'Ana' },
    });
    expect(await w.queue.execute(only, true)).toStrictEqual({ ok: true, value: null });
  });

  test('[TGQUEU-BUS-U11] a run that did not start holds its pull request only until a later run of the trigger starts', async () => {
    const pulls = { ok: true as const, value: [OLDEST, NEWER] };
    const w = world({ pulls: [pulls, pulls] });
    const failed = {
      ...runOf('abc123', 'c1'),
      at: '2026-12-01T09:00:00.000Z',
      chat: null,
      error: 'A cópia de trabalho não foi criada.',
    };
    w.state.record('/repo/loja', 'prs', failed);
    expect(await w.queue.execute(QUEUED)).toStrictEqual({
      ok: true,
      value: { pull: NEWER, repository: 'ana/loja', login: 'Ana' },
    });
    const later = { ...runOf('def456', 'c2'), at: '2026-12-01T09:10:00.000Z' };
    w.state.record('/repo/loja', 'prs', { ...later, pull: { ...later.pull, number: 13 } });
    expect(await w.queue.execute(QUEUED)).toStrictEqual({
      ok: true,
      value: { pull: OLDEST, repository: 'ana/loja', login: 'Ana' },
    });
  });
  test('[TGQUEU-BUS-U12] without quota the reading is refused with the resource and the hour, and the queue moves at the first look after the reset', async () => {
    const quota = {
      code: 'quota-low',
      message: 'A cota de REST do GitHub desta conta está no limite do app: volta às 13:00 UTC.',
    };
    const w = world({
      pulls: [
        { ok: false, error: quota },
        { ok: true, value: [OLDEST] },
      ],
    });
    expect(await w.queue.execute(QUEUED)).toStrictEqual({ ok: false, error: quota });
    expect(await w.queue.execute(QUEUED)).toStrictEqual({
      ok: true,
      value: { pull: OLDEST, repository: 'ana/loja', login: 'Ana' },
    });
  });
});
