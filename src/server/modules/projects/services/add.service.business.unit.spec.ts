import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { ManifestsRepository } from '../repositories/manifests.repository';
import { OpenedRepository } from '../repositories/opened.repository';
import { AddService } from './add.service';
import { DescribeService } from './describe.service';
import { PersonService } from './person.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-projects-add-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function world(repositories: readonly string[]) {
  const secret = folder();
  const git = new FixedMock(repositories, 'Ana Souza');
  const manifests = new ManifestsRepository(new FsAdapter('/'));
  const opened = new OpenedRepository(new FsAdapter(secret));
  const service = new AddService(
    git,
    manifests,
    opened,
    new DescribeService(manifests, new PersonService(git)),
  );
  return { service, opened };
}

describe('AddService', () => {
  test('[PJADDS-BUS-U01] opens the root of the repository, creating .verbo with the folder name', async () => {
    const repo = folder();
    mkdirSync(join(repo, 'src'));
    const { service, opened } = world([repo]);
    expect(await service.execute(join(repo, 'src'))).toStrictEqual({
      ok: true,
      value: { path: repo, name: basename(repo), person: 'ana-souza' },
    });
    expect(readFileSync(join(repo, '.verbo/verbo.yaml'), 'utf8')).toBe(
      `version: 1\nname: ${basename(repo)}\n`,
    );
    expect(opened.all()).toStrictEqual({ ok: true, value: [repo] });
  });

  test('[PJADDS-BUS-U02] a project that already has .verbo is read as it is', async () => {
    const repo = folder();
    mkdirSync(join(repo, '.verbo'));
    writeFileSync(join(repo, '.verbo/verbo.yaml'), 'version: 1\nname: Loja\n# do time\n');
    const { service } = world([repo]);
    expect(await service.execute(repo)).toStrictEqual({
      ok: true,
      value: { path: repo, name: 'Loja', person: 'ana-souza' },
    });
    expect(readFileSync(join(repo, '.verbo/verbo.yaml'), 'utf8')).toBe(
      'version: 1\nname: Loja\n# do time\n',
    );
  });

  test('[PJADDS-BUS-U03] a folder outside a git repository is refused, and nothing is opened', async () => {
    const loose = folder();
    const { service, opened } = world([]);
    expect(await service.execute(loose)).toStrictEqual({
      ok: false,
      error: { code: 'not-a-repository', message: `${loose} não está num repositório git.` },
    });
    expect(existsSync(join(loose, '.verbo'))).toBe(false);
    expect(opened.all()).toStrictEqual({ ok: true, value: [] });
  });
});
