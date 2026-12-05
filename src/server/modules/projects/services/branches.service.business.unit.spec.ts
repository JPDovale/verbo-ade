import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { ManifestsRepository } from '../repositories/manifests.repository';
import { BranchesService } from './branches.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-projects-branches-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um repositório com o `verbo.yaml` dado, num git que conhece as branches dadas. */
function world(manifest: string, current: string | null = 'main') {
  const repo = folder();
  mkdirSync(join(repo, '.verbo'));
  writeFileSync(join(repo, '.verbo/verbo.yaml'), manifest);
  const git = new FixedMock([repo], 'Ana Souza', {
    all: ['develop', 'main', 'origin/main'],
    current,
  });
  return { repo, service: new BranchesService(git, new ManifestsRepository(new FsAdapter('/'))) };
}

describe('BranchesService', () => {
  test('[BRAN0-BUS-U01] lists the branches, the current one and the base of verbo.yaml', async () => {
    const { repo, service } = world('version: 1\nname: Loja\nbase: develop\n');
    expect(await service.execute(repo)).toStrictEqual({
      ok: true,
      value: { branches: ['develop', 'main', 'origin/main'], current: 'main', base: 'develop' },
    });
  });

  test('[BRAN0-BUS-U02] without a base chosen, the base is null', async () => {
    const { repo, service } = world('version: 1\nname: Loja\n');
    expect(await service.execute(repo)).toStrictEqual({
      ok: true,
      value: { branches: ['develop', 'main', 'origin/main'], current: 'main', base: null },
    });
  });

  test('[BRAN0-BUS-U03] a project without verbo.yaml has no base either', async () => {
    const repo = folder();
    const service = new BranchesService(
      new FixedMock([repo]),
      new ManifestsRepository(new FsAdapter('/')),
    );
    expect(await service.execute(repo)).toStrictEqual({
      ok: true,
      value: { branches: ['main'], current: 'main', base: null },
    });
  });

  test('[BRAN0-BUS-U04] a detached HEAD has no current branch', async () => {
    const { repo, service } = world('version: 1\nname: Loja\n', null);
    expect(await service.execute(repo)).toStrictEqual({
      ok: true,
      value: { branches: ['develop', 'main', 'origin/main'], current: null, base: null },
    });
  });

  test('[BRAN0-BUS-U05] a folder outside a repository is refused', async () => {
    const { service } = world('version: 1\nname: Loja\n');
    const loose = folder();
    expect(await service.execute(loose)).toStrictEqual({
      ok: false,
      error: { code: 'not-a-repository', message: `${loose} não está num repositório git.` },
    });
  });

  test('[BRAN0-BUS-U06] an invalid verbo.yaml is refused with what is wrong', async () => {
    const { repo, service } = world('version: 1\nname: Loja\nbase: dois pontos..\n');
    expect(await service.execute(repo)).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-manifest',
        message: '.verbo/verbo.yaml: base: Use um nome de branch do git.',
      },
    });
  });
});
