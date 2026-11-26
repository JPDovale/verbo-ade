import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { isCode, isSpec, listFiles } from './files.js';

let root = '';

function touch(path: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), '');
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'imago-files-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('listFiles', () => {
  test('[FILES-BUS-U01] lists the files of a folder in depth, relative to the root', () => {
    touch('src/a.ts');
    touch('src/b/c.ts');
    touch('src/b/d/e.tsx');
    expect(listFiles(root, 'src')).toStrictEqual(['src/a.ts', 'src/b/c.ts', 'src/b/d/e.tsx']);
  });

  test('[FILES-BUS-U02] the list is sorted as a whole, across folders', () => {
    touch('src/a/x.ts');
    touch('src/a.ts');
    expect(listFiles(root, 'src')).toStrictEqual(['src/a.ts', 'src/a/x.ts']);
  });

  test('[FILES-BUS-U03] dependencies, build outputs, the mutation copy and git are skipped', () => {
    touch('src/node_modules/x/index.ts');
    touch('src/dist/a.js');
    touch('src/out/a.js');
    touch('src/mutation-sandbox/a.ts');
    touch('src/.git/HEAD');
    touch('src/kept.ts');
    expect(listFiles(root, 'src')).toStrictEqual(['src/kept.ts']);
  });

  test('[FILES-BUS-U04] a skipped name is skipped even as a file', () => {
    touch('src/dist');
    touch('src/distant.ts');
    expect(listFiles(root, 'src')).toStrictEqual(['src/distant.ts']);
  });

  test('[FILES-BUS-U05] a missing folder has no files', () => {
    expect(listFiles(root, 'missing')).toStrictEqual([]);
  });

  test('[FILES-BUS-U06] an empty folder has no files', () => {
    mkdirSync(join(root, 'src/empty'), { recursive: true });
    expect(listFiles(root, 'src')).toStrictEqual([]);
  });
});

describe('isCode', () => {
  test('[FILES-BUS-U07] .ts and .tsx files are code', () => {
    expect(isCode('src/a.ts')).toBe(true);
    expect(isCode('src/a.tsx')).toBe(true);
  });

  test('[FILES-BUS-U08] declaration files are not code', () => {
    expect(isCode('src/env.d.ts')).toBe(false);
  });

  test('[FILES-BUS-U09] other extensions are not code', () => {
    expect(isCode('src/a.js')).toBe(false);
    expect(isCode('src/a.ts.bak')).toBe(false);
    expect(isCode('src/a.tsy')).toBe(false);
    expect(isCode('src/ats')).toBe(false);
  });
});

describe('isSpec', () => {
  test('[FILES-BUS-U10] .spec.ts and .spec.tsx files are specs', () => {
    expect(isSpec('src/a.business.unit.spec.ts')).toBe(true);
    expect(isSpec('src/a.spec.tsx')).toBe(true);
  });

  test('[FILES-BUS-U11] other files are not specs', () => {
    expect(isSpec('src/a.ts')).toBe(false);
    expect(isSpec('src/a.spec.js')).toBe(false);
    expect(isSpec('src/a.spec.ts.snap')).toBe(false);
    expect(isSpec('src/a.spec.tsy')).toBe(false);
    expect(isSpec('src/aspec.ts')).toBe(false);
    expect(isSpec('src/a.specs.ts')).toBe(false);
  });
});
