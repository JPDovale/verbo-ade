import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { checkStructure } from './structure.js';

const made: string[] = [];

afterEach(() => {
  made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function emptyRepository(): string {
  const root = mkdtempSync(join(tmpdir(), 'verbo-structure-'));
  made.push(root);
  return root;
}

function manifest(entries: Readonly<Record<string, string>>): Manifest {
  return {
    version: 1,
    app: {
      entries,
      folders: {},
      packages: { shared: [], main: [], preload: [], renderer: [], primitives: [] },
    },
    tools: {},
  };
}

describe('checkStructure', () => {
  test('[STRUCT-BUS-U01] a repository that follows the manifest passes', async () => {
    expect(await checkStructure(emptyRepository(), manifest({}))).toStrictEqual({
      name: 'structure',
      status: 'pass',
      detail: 'a estrutura segue o manifesto',
      problems: [],
    });
  });

  test('[STRUCT-BUS-U02] each broken rule fails the gate as a problem', async () => {
    const declared = manifest({ 'src/main/index.ts': 'A montagem do processo principal.' });
    expect(await checkStructure(emptyRepository(), declared)).toStrictEqual({
      name: 'structure',
      status: 'fail',
      detail: '1 problema(s)',
      problems: [
        {
          code: 'VERBO-S001',
          location: '.quality/quality.json',
          message: 'A entrada src/main/index.ts está declarada, mas não existe.',
          hint: 'Remova a declaração, ou crie a entrada.',
        },
      ],
    });
  });
});
