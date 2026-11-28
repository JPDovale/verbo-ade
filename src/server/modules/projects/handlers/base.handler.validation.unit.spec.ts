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

describe('BaseHandler (validation)', () => {
  test('[BASE0-VAL-U01] refuses a branch name with spaces, and verbo.yaml stays', async () => {
    const w = world();
    expect(await dispatch(w.base, { path: w.repo, branch: 'minha branch' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'branch: Use um nome de branch do git.' },
    });
    expect(readFileSync(join(w.repo, '.verbo/verbo.yaml'), 'utf8')).toBe(
      'version: 1\nname: Loja\n',
    );
  });

  test('[BASE0-VAL-U02] refuses a branch name with ..', async () => {
    const w = world();
    expect(await dispatch(w.base, { path: w.repo, branch: 'main..develop' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'branch: Use um nome de branch do git.' },
    });
  });

  test('[BASE0-VAL-U03] refuses a relative path', async () => {
    expect(await dispatch(world().base, { path: 'loja', branch: 'main' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'path: Use o caminho absoluto da pasta do projeto.',
      },
    });
  });

  test('[BASE0-VAL-U04] refuses an input without the branch (null is how to take it out)', async () => {
    const w = world();
    expect(await dispatch(w.base, { path: w.repo })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'branch: Invalid input: expected string, received undefined',
      },
    });
  });
});
