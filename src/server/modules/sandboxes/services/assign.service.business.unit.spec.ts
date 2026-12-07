import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock, type FixedBranches } from '../../../shared/providers/git/mocks/fixed.mock';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { BranchesService } from '../../projects/services/branches.service';
import { RecordsRepository } from '../repositories/records.repository';
import { AssignService } from './assign.service';
import { CheckoutService } from './checkout.service';

const AT = '2026-11-28T10:00:00.000Z';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-assign-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um projeto (um repositório com as branches dadas), a pasta das cópias e os registros. */
function world(known: FixedBranches = { all: ['main', 'develop'], current: 'main' }) {
  const repo = folder();
  const copies = folder();
  const git = new FixedMock([repo], 'Ana Souza', known);
  const records = new RecordsRepository(new FsAdapter(folder()));
  const manifests = new ManifestsRepository(new FsAdapter('/'));
  const assign = new AssignService(
    git,
    new BranchesService(git, manifests),
    new CheckoutService(git, new FsAdapter(copies), new FixedClock(AT)),
    records,
  );
  return { repo, copies, git, records, manifests, assign };
}

describe('AssignService', () => {
  test('[ASSIGN-BUS-U01] a worktree of its own, on a new branch from the current one, registered as a stopped task sandbox', async () => {
    const { repo, copies, git, records, assign } = world();
    const path = join(copies, 'tela-de-login-t1');
    expect(await assign.execute(repo, 'Tela de login')).toStrictEqual({
      ok: true,
      value: { path, branch: 'verbo/tela-de-login', from: 'main' },
    });
    expect(git.worktrees).toStrictEqual([
      { path, checkout: { from: 'main', branch: 'verbo/tela-de-login' } },
    ]);
    expect(existsSync(path)).toBe(true);
    expect(records.all()).toStrictEqual({
      ok: true,
      value: [
        {
          id: 'tela-de-login-t1',
          project: repo,
          name: 'Tela de login',
          path,
          from: 'main',
          branch: 'verbo/tela-de-login',
          ports: {},
          open: null,
          prepared: false,
          created: AT,
          kind: 'task',
        },
      ],
    });
  });

  test('[ASSIGN-BUS-U02] the base of the project wins, and from a folder inside it the copy is of the same repository', async () => {
    const { repo, copies, git, manifests, assign } = world();
    manifests.write(repo, { version: 1, name: 'Loja', base: 'develop' });
    expect(await assign.execute(join(repo, 'apps'), 'Busca')).toStrictEqual({
      ok: true,
      value: { path: join(copies, 'busca-t1'), branch: 'verbo/busca', from: 'develop' },
    });
    expect(git.worktrees).toStrictEqual([
      { path: join(copies, 'busca-t1'), checkout: { from: 'develop', branch: 'verbo/busca' } },
    ]);
  });

  test('[ASSIGN-BUS-U03] the branch takes the first 40 letters of the name, a name with no letters is a task, and a taken one gets a number', async () => {
    const { repo, assign } = world({
      all: ['main', 'verbo/busca', 'verbo/busca-2', 'origin/verbo/tarefa'],
      current: 'main',
    });
    const long = await assign.execute(repo, 'Corrija o login quando a senha expira e a sessão cai');
    const blank = await assign.execute(repo, '…');
    const taken = await assign.execute(repo, 'Busca');
    expect(long.ok && long.value.branch).toBe('verbo/corrija-o-login-quando-a-senha-expira-e');
    expect(blank.ok && blank.value.branch).toBe('verbo/tarefa');
    expect(taken.ok && taken.value.branch).toBe('verbo/busca-3');
  });

  test('[ASSIGN-BUS-U04] with no base and a detached root, or outside a repository, no copy is made', async () => {
    const detached = world({ all: ['main'], current: null });
    const outside = folder();
    expect(await detached.assign.execute(detached.repo, 'Busca')).toStrictEqual({
      ok: false,
      error: {
        code: 'no-base',
        message:
          'O projeto não tem branch base e a raiz não está numa branch: escolha a branch base do projeto.',
      },
    });
    expect(await detached.assign.execute(outside, 'Busca')).toStrictEqual({
      ok: false,
      error: { code: 'not-a-repository', message: `${outside} não está num repositório git.` },
    });
    expect(readdirSync(detached.copies)).toStrictEqual([]);
    expect(detached.records.all()).toStrictEqual({ ok: true, value: [] });
  });

  test('[ASSIGN-BUS-U05] with a ref of the origin, the new branch starts at its fetched commit and keeps the base it compares to', async () => {
    const { repo, copies, git, assign } = world();
    git.remote.set('refs/pull/12/head', 'abc123');
    const path = join(copies, 'revisao-12-t1');
    const made = await assign.execute(repo, 'Revisão 12', 'synchronized', {
      ref: 'refs/pull/12/head',
    });
    expect(made).toStrictEqual({
      ok: true,
      value: { path, branch: 'verbo/revisao-12', from: 'main' },
    });
    expect(git.syncs).toStrictEqual([{ folder: repo, base: 'main' }]);
    expect(git.fetches).toStrictEqual([{ folder: repo, ref: 'refs/pull/12/head' }]);
    expect(git.worktrees).toStrictEqual([
      { path, checkout: { from: 'abc123', branch: 'verbo/revisao-12' } },
    ]);
  });

  test('[ASSIGN-BUS-U06] a ref that cannot be fetched makes no copy', async () => {
    const { repo, git, assign } = world();
    git.fetchError = { code: 'git-base-sync-failed', message: 'sem rede' };
    expect(
      await assign.execute(repo, 'Revisão', 'local', { ref: 'refs/pull/1/head' }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'git-base-sync-failed', message: 'sem rede' },
    });
    expect(git.syncs).toStrictEqual([]);
    expect(git.worktrees).toStrictEqual([]);
  });
});
