import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { ManifestsRepository } from '../repositories/manifests.repository';
import { BaseService } from './base.service';
import { DescribeService } from './describe.service';
import { PersonService } from './person.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-projects-base-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** O serviço num git que conhece `develop` e `main`, com o disco de verdade. */
function serviceFor(repositories: readonly string[]) {
  const git = new FixedMock(repositories, 'Ana Souza', {
    all: ['develop', 'main'],
    current: 'main',
  });
  const manifests = new ManifestsRepository(new FsAdapter('/'));
  return new BaseService(git, manifests, new DescribeService(manifests, new PersonService(git)));
}

/** Um repositório com o `verbo.yaml` dado. */
function repoWith(manifest: string): string {
  const repo = folder();
  mkdirSync(join(repo, '.verbo'));
  writeFileSync(join(repo, '.verbo/verbo.yaml'), manifest);
  return repo;
}

describe('BaseService', () => {
  test('[BASE1-BUS-U01] writes the base into verbo.yaml, keeping the name', async () => {
    const repo = repoWith('version: 1\nname: Loja\n');
    expect(await serviceFor([repo]).execute(repo, 'develop')).toStrictEqual({
      ok: true,
      value: 'develop',
    });
    expect(readFileSync(join(repo, '.verbo/verbo.yaml'), 'utf8')).toBe(
      'version: 1\nname: Loja\nbase: develop\n',
    );
  });

  test('[BASE1-BUS-U02] choosing another base replaces the old one', async () => {
    const repo = repoWith('version: 1\nname: Loja\nbase: develop\n');
    expect(await serviceFor([repo]).execute(repo, 'main')).toStrictEqual({
      ok: true,
      value: 'main',
    });
    expect(readFileSync(join(repo, '.verbo/verbo.yaml'), 'utf8')).toBe(
      'version: 1\nname: Loja\nbase: main\n',
    );
  });

  test('[BASE1-BUS-U03] null removes the base', async () => {
    const repo = repoWith('version: 1\nname: Loja\nbase: develop\n');
    expect(await serviceFor([repo]).execute(repo, null)).toStrictEqual({ ok: true, value: null });
    expect(readFileSync(join(repo, '.verbo/verbo.yaml'), 'utf8')).toBe('version: 1\nname: Loja\n');
  });

  test('[BASE1-BUS-U04] a branch the repository does not have is refused, and nothing changes', async () => {
    const repo = repoWith('version: 1\nname: Loja\n');
    expect(await serviceFor([repo]).execute(repo, 'feature/nova')).toStrictEqual({
      ok: false,
      error: {
        code: 'unknown-branch',
        message: 'A branch feature/nova não existe no repositório.',
      },
    });
    expect(readFileSync(join(repo, '.verbo/verbo.yaml'), 'utf8')).toBe('version: 1\nname: Loja\n');
  });

  test('[BASE1-BUS-U05] a project without verbo.yaml gets one with the folder name', async () => {
    const repo = folder();
    expect(await serviceFor([repo]).execute(repo, 'main')).toStrictEqual({
      ok: true,
      value: 'main',
    });
    expect(readFileSync(join(repo, '.verbo/verbo.yaml'), 'utf8')).toBe(
      `version: 1\nname: ${basename(repo)}\nbase: main\n`,
    );
  });

  test('[BASE1-BUS-U06] a folder outside a repository is refused, and no verbo.yaml is born', async () => {
    const loose = folder();
    expect(await serviceFor([]).execute(loose, 'main')).toStrictEqual({
      ok: false,
      error: { code: 'not-a-repository', message: `${loose} não está num repositório git.` },
    });
    expect(existsSync(join(loose, '.verbo'))).toBe(false);
  });

  test('[BASE1-BUS-U07] an invalid verbo.yaml is refused, and stays as it was', async () => {
    const repo = repoWith('version: 0\n');
    expect(await serviceFor([repo]).execute(repo, 'main')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-manifest',
        message:
          '.verbo/verbo.yaml: version: Invalid input: expected 1; name: Invalid input: expected string, received undefined',
      },
    });
    expect(readFileSync(join(repo, '.verbo/verbo.yaml'), 'utf8')).toBe('version: 0\n');
  });

  test('[BASE1-BUS-U08] the rest of verbo.yaml (the folders of the context) stays when the base changes or leaves', async () => {
    const folders = 'folders:\n  - remote: git@github.com:ana/api.git\n    name: api\n';
    const repo = repoWith(`version: 1\nname: Loja\nbase: main\n${folders}`);
    await serviceFor([repo]).execute(repo, 'develop');
    expect(readFileSync(join(repo, '.verbo/verbo.yaml'), 'utf8')).toBe(
      `version: 1\nname: Loja\nbase: develop\n${folders}`,
    );
    await serviceFor([repo]).execute(repo, null);
    expect(readFileSync(join(repo, '.verbo/verbo.yaml'), 'utf8')).toBe(
      `version: 1\nname: Loja\n${folders}`,
    );
  });
});
