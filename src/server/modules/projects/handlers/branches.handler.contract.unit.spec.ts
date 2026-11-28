import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { projectsContract } from '../../../../shared/contracts/projects.contract';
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

describe('BranchesHandler (contract)', () => {
  test('[BRANCH-CTR-U01] serves the branches operation of the projects contract', () => {
    expect(world().branches.contract).toBe(projectsContract.branches);
  });

  test('[BRANCH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const w = world();
    expect(await dispatch(w.branches, { path: w.repo })).toStrictEqual({
      ok: true,
      value: { branches: ['develop', 'main', 'origin/main'], current: 'main', base: null },
    });
  });
});
