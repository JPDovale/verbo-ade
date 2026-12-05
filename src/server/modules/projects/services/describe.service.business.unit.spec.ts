import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { ManifestsRepository } from '../repositories/manifests.repository';
import { DescribeService } from './describe.service';
import { PersonService } from './person.service';

const roots: string[] = [];

function project(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-describe-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function service(): DescribeService {
  return new DescribeService(
    new ManifestsRepository(new FsAdapter('/')),
    new PersonService(new FixedMock([], 'Ana Souza')),
  );
}

describe('DescribeService', () => {
  test('[PJDSCS-BUS-U01] the name comes from .verbo/verbo.yaml, with the person of the project', async () => {
    const dir = project();
    mkdirSync(join(dir, '.verbo'));
    writeFileSync(join(dir, '.verbo/verbo.yaml'), 'version: 1\nname: Loja\n');
    expect(await service().execute(dir)).toStrictEqual({
      ok: true,
      value: { path: dir, name: 'Loja', person: 'ana-souza' },
    });
  });

  test('[PJDSCS-BUS-U02] without a manifest, the name is the one of the folder', async () => {
    const dir = project();
    expect(await service().execute(dir)).toStrictEqual({
      ok: true,
      value: { path: dir, name: basename(dir), person: 'ana-souza' },
    });
  });

  test('[PJDSCS-BUS-U03] a manifest out of the format is the error', async () => {
    const dir = project();
    mkdirSync(join(dir, '.verbo'));
    writeFileSync(join(dir, '.verbo/verbo.yaml'), 'name: Loja\n');
    expect(await service().execute(dir)).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-manifest',
        message: '.verbo/verbo.yaml: version: Invalid input: expected 1',
      },
    });
  });
});
