import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as FixedGit } from '../../../shared/providers/git/mocks/fixed.mock';
import { GrantsRepository } from '../repositories/grants.repository';
import { ExposeService } from './expose.service';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const LOJA = '/projetos/loja';
const SPEC = 'apps/api/src/old.spec.ts [testes-preservacao] spec apagado';

/** O serviço com uma pasta privada nova, onde a branch do banco já tem uma aprovação. */
async function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-expose-'));
  roots.push(dir);
  const git = new FixedGit([LOJA], 'Ana Souza', { all: ['feat/banco'], current: 'feat/banco' });
  await git.addWorktree(LOJA, `${LOJA}-banco`, { branch: 'feat/banco', from: 'feat/banco' });
  const approvals = new GrantsRepository(new FsAdapter(dir));
  approvals.add(LOJA, 'feat/banco', {
    by: 'ana-souza',
    at: '2026-12-03T10:00:00.000Z',
    chat: 'polaris-1',
    items: [SPEC],
  });
  return { dir, expose: new ExposeService(git, approvals) };
}

describe('ExposeService', () => {
  test('[APEXPO-BUS-U01] a branch with approvals gets VERBO_APPROVALS, from the project or from a worktree of it', async () => {
    const { dir, expose } = await setup();
    const file = join(dir, 'approvals', 'projetos-loja-feat-banco.json');
    expect(await expose.execute(LOJA, 'feat/banco')).toStrictEqual({ VERBO_APPROVALS: file });
    expect(await expose.execute(`${LOJA}-banco`, 'feat/banco')).toStrictEqual({
      VERBO_APPROVALS: file,
    });
    expect(JSON.parse(readFileSync(file, 'utf8'))).toStrictEqual({
      version: 1,
      project: LOJA,
      branch: 'feat/banco',
      items: [SPEC],
      approvals: [
        { by: 'ana-souza', at: '2026-12-03T10:00:00.000Z', chat: 'polaris-1', items: [SPEC] },
      ],
    });
  });

  test('[APEXPO-BUS-U02] without approvals, a branch, a project or a repository, the variable does not go', async () => {
    const { expose } = await setup();
    expect(await expose.execute(LOJA, 'feat/conquistas')).toStrictEqual({});
    expect(await expose.execute(LOJA, null)).toStrictEqual({});
    expect(await expose.execute(undefined, 'feat/banco')).toStrictEqual({});
    expect(await expose.execute('/fora', 'feat/banco')).toStrictEqual({});
  });
});
