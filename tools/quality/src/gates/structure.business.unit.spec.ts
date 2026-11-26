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
  const root = mkdtempSync(join(tmpdir(), 'imago-structure-'));
  made.push(root);
  return root;
}

function manifest(entries: Readonly<Record<string, string>>): Manifest {
  return {
    version: 1,
    app: {
      entries,
      folders: {},
      packages: { shared: [], main: [], preload: [], renderer: [] },
    },
    tools: {},
  };
}

describe('checkStructure', () => {
  test('[STRUCT-BUS-U01] a repository that follows the manifest passes', () => {
    expect(checkStructure(emptyRepository(), manifest({}))).toStrictEqual({
      name: 'structure',
      status: 'pass',
      detail: 'a estrutura segue o manifesto',
      problems: [],
    });
  });

  test('[STRUCT-BUS-U02] each broken rule fails the gate as a problem', () => {
    const declared = manifest({ 'src/main/index.ts': 'A montagem do processo principal.' });
    expect(checkStructure(emptyRepository(), declared)).toStrictEqual({
      name: 'structure',
      status: 'fail',
      detail: '1 problema(s)',
      problems: [
        {
          code: 'IMAGO-S001',
          location: '.imago/quality.json',
          message: 'A entrada src/main/index.ts está declarada, mas não existe.',
          hint: 'Remova a declaração, ou crie a entrada.',
        },
      ],
    });
  });
});
