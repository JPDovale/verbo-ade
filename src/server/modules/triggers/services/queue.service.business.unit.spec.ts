import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ScriptedMock as GithubMock } from '../../../shared/providers/code-host/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { AccountsRepository } from '../../code-host/repositories/accounts.repository';
import { QueueService } from './queue.service';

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
};
const NEWER = { ...OLDEST, number: 13, commit: 'def456', ref: 'refs/pull/13/head' };

type Script = ConstructorParameters<typeof GithubMock>[0];

/** As contas do GitHub desta máquina: a `maria` (que não revisa) e a `ana`. */
const MARIA = { id: 'maria', login: 'maria' };
const ANA = { id: 'ana-github', login: 'Ana' };

/** A fila com o roteiro dado da hospedagem e as contas dela nesta máquina. */
function world(script: Script, signed: readonly (typeof ANA)[] = [MARIA, ANA]) {
  const secret = folder();
  const github = new GithubMock(script);
  const accounts = new AccountsRepository(new FsAdapter(secret), github);
  signed.forEach((account) => accounts.put(account));
  return { secret, github, queue: new QueueService(accounts, github) };
}

describe('QueueService', () => {
  test('[TGQUEU-BUS-U01] the turn is the oldest open pull request of the origin repository, seen by the account that reviews', async () => {
    const w = world({ pulls: [{ ok: true, value: [OLDEST, NEWER] }] });
    expect(await w.queue.execute('/repo/loja', ['ana', 'bot'])).toStrictEqual({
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
    expect(await w.queue.execute('/repo/loja', ['ana', 'bot'])).toStrictEqual({
      ok: true,
      value: null,
    });
  });

  test('[TGQUEU-BUS-U03] without an account among the reviewers on this machine the queue does not move here', async () => {
    const w = world({}, [MARIA]);
    expect(await w.queue.execute('/repo/loja', ['ana', 'bot'])).toStrictEqual({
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
    expect(await w.queue.execute('/repo/loja', ['ana', 'bot'])).toStrictEqual({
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
    expect(await w.queue.execute('/repo/loja', ['ana', 'bot'])).toStrictEqual({
      ok: false,
      error: failure,
    });
  });
});
