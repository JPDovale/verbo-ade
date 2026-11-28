import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { ManifestsRepository } from '../repositories/manifests.repository';
import { BaseService } from '../services/base.service';
import { BranchesService } from '../services/branches.service';
import { DescribeService } from '../services/describe.service';
import { PersonService } from '../services/person.service';
import { BaseHandler } from './base.handler';
import { BranchesHandler } from './branches.handler';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-projects-handlers-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um repositório com o `verbo.yaml` (o nome Loja), num git com `develop`, `main` e `origin/main`. */
function world() {
  const repo = folder();
  mkdirSync(join(repo, '.verbo'));
  writeFileSync(join(repo, '.verbo/verbo.yaml'), 'version: 1\nname: Loja\n');
  const git = new FixedMock([repo], 'Ana Souza', {
    all: ['develop', 'main', 'origin/main'],
    current: 'main',
  });
  const manifests = new ManifestsRepository(new FsAdapter('/'));
  const described = new DescribeService(manifests, new PersonService(git));
  return {
    repo,
    branches: new BranchesHandler(new BranchesService(git, manifests)),
    base: new BaseHandler(new BaseService(git, manifests, described)),
  };
}

describe('BranchesHandler', () => {
  test('[BRANCH-BUS-U01] lists the branches of the repository, the current one and no base yet', async () => {
    const w = world();
    expect(await dispatch(w.branches, { path: w.repo })).toStrictEqual({
      ok: true,
      value: { branches: ['develop', 'main', 'origin/main'], current: 'main', base: null },
    });
  });

  test('[BRANCH-BUS-U02] the base chosen for the project shows up', async () => {
    const w = world();
    await dispatch(w.base, { path: w.repo, branch: 'develop' });
    expect(await dispatch(w.branches, { path: w.repo })).toStrictEqual({
      ok: true,
      value: { branches: ['develop', 'main', 'origin/main'], current: 'main', base: 'develop' },
    });
  });

  test('[BRANCH-BUS-U03] a folder outside a repository is refused', async () => {
    const w = world();
    const loose = folder();
    expect(await dispatch(w.branches, { path: loose })).toStrictEqual({
      ok: false,
      error: { code: 'not-a-repository', message: `${loose} não está num repositório git.` },
    });
  });
});
