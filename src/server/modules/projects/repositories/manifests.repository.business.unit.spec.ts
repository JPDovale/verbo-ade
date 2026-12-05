import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ManifestsRepository } from './manifests.repository';

const roots: string[] = [];

function project(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-manifests-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const disk = new FsAdapter('/');

describe('ManifestsRepository', () => {
  test('[PJMANR-BUS-U01] a project without .verbo/verbo.yaml has no manifest', () => {
    expect(new ManifestsRepository(disk).read(project())).toStrictEqual({ ok: true, value: null });
  });

  test('[PJMANR-BUS-U02] what is written in .verbo/verbo.yaml is what is read back', () => {
    const dir = project();
    const manifests = new ManifestsRepository(disk);
    manifests.write(dir, { version: 1, name: 'Loja' });
    expect(readFileSync(join(dir, '.verbo/verbo.yaml'), 'utf8')).toBe('version: 1\nname: Loja\n');
    expect(manifests.read(dir)).toStrictEqual({ ok: true, value: { version: 1, name: 'Loja' } });
  });

  test('[PJMANR-BUS-U03] a manifest out of the format is an error that points the file', () => {
    const dir = project();
    mkdirSync(join(dir, '.verbo'));
    writeFileSync(join(dir, '.verbo/verbo.yaml'), 'version: 0\nname: Loja\n');
    expect(new ManifestsRepository(disk).read(dir)).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-manifest',
        message: '.verbo/verbo.yaml: version: Invalid input: expected 1',
      },
    });
  });
});
