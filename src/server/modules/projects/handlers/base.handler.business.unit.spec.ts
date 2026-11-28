import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

describe('BaseHandler', () => {
  test('[BASE0-BUS-U01] chooses the base of the project, written in verbo.yaml', async () => {
    const w = world();
    expect(await dispatch(w.base, { path: w.repo, branch: 'origin/main' })).toStrictEqual({
      ok: true,
      value: { base: 'origin/main' },
    });
    expect(readFileSync(join(w.repo, '.verbo/verbo.yaml'), 'utf8')).toBe(
      'version: 1\nname: Loja\nbase: origin/main\n',
    );
  });

  test('[BASE0-BUS-U02] null takes the base out of verbo.yaml', async () => {
    const w = world();
    await dispatch(w.base, { path: w.repo, branch: 'develop' });
    expect(await dispatch(w.base, { path: w.repo, branch: null })).toStrictEqual({
      ok: true,
      value: { base: null },
    });
    expect(readFileSync(join(w.repo, '.verbo/verbo.yaml'), 'utf8')).toBe(
      'version: 1\nname: Loja\n',
    );
  });

  test('[BASE0-BUS-U03] a branch the repository does not have is refused, and verbo.yaml stays', async () => {
    const w = world();
    expect(await dispatch(w.base, { path: w.repo, branch: 'feature/nova' })).toStrictEqual({
      ok: false,
      error: {
        code: 'unknown-branch',
        message: 'A branch feature/nova não existe no repositório.',
      },
    });
    expect(readFileSync(join(w.repo, '.verbo/verbo.yaml'), 'utf8')).toBe(
      'version: 1\nname: Loja\n',
    );
  });
});
