import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { FixedMock as Homes } from '../../../shared/providers/home/mocks/fixed.mock';
import { ManifestsRepository } from '../repositories/manifests.repository';
import { OpenedRepository } from '../repositories/opened.repository';
import { DescribeService } from './describe.service';
import { ListService } from './list.service';
import { PersonService } from './person.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-projects-list-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function manifest(dir: string, text: string): void {
  mkdirSync(join(dir, '.verbo'), { recursive: true });
  writeFileSync(join(dir, '.verbo/verbo.yaml'), text);
}

describe('ListService', () => {
  test('[PJLSTS-BUS-U01] lists the open projects in order, and the ones that do not read apart', async () => {
    const secret = folder();
    const shop = folder();
    const broken = folder();
    manifest(shop, 'version: 1\nname: Loja\n');
    manifest(broken, 'version: 9\n');
    const opened = new OpenedRepository(new FsAdapter(secret));
    opened.add(shop);
    opened.add(broken);
    const listed = await new ListService(
      opened,
      new DescribeService(
        new ManifestsRepository(new FsAdapter('/')),
        new PersonService(new FixedMock([], 'Ana')),
      ),
    ).execute();
    expect(listed).toStrictEqual({
      ok: true,
      value: {
        projects: [{ path: shop, name: 'Loja', person: 'ana' }],
        invalid: [
          {
            scope: 'project',
            path: broken,
            message: '.verbo/verbo.yaml: name: Invalid input: expected string, received undefined',
          },
        ],
      },
    });
  });

  test('[PJLSTS-BUS-U02] a projects.yaml out of the format is the error', async () => {
    const secret = folder();
    writeFileSync(join(secret, 'projects.yaml'), 'version: 1\nprojects: nada\n');
    const listed = await new ListService(
      new OpenedRepository(new FsAdapter(secret)),
      new DescribeService(
        new ManifestsRepository(new FsAdapter('/')),
        new PersonService(new FixedMock([])),
      ),
    ).execute();
    expect(listed).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-projects',
        message: 'projects.yaml: projects: Invalid input: expected array, received string',
      },
    });
  });

  test('[PJLSTS-BUS-U03] an open project that is a folder of the context of another open one says which', async () => {
    const shop = folder();
    const api = folder();
    manifest(shop, 'version: 1\nname: Loja\n');
    manifest(api, 'version: 1\nname: api\n');
    const opened = new OpenedRepository(new FsAdapter(folder()));
    opened.add(shop);
    opened.add(api);
    const listed = await new ListService(
      opened,
      new DescribeService(
        new ManifestsRepository(new FsAdapter('/')),
        new PersonService(new FixedMock([], 'Ana')),
      ),
      new Homes({ [api]: shop }),
    ).execute();
    expect(listed).toStrictEqual({
      ok: true,
      value: {
        projects: [
          { path: shop, name: 'Loja', person: 'ana' },
          { path: api, name: 'api', person: 'ana', primary: shop },
        ],
        invalid: [],
      },
    });
  });
});
