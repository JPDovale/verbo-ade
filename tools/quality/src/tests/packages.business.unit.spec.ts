import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { packageFiles, testPackages } from './packages.js';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempRoot(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), 'imago-packages-'));
  dirs.push(root);
  Object.entries(files).forEach(([file, code]) => {
    mkdirSync(join(root, dirname(file)), { recursive: true });
    writeFileSync(join(root, file), code);
  });
  return root;
}

const manifest: Manifest = {
  version: 1,
  app: {
    entries: { 'src/main/index.ts': 'A montagem do processo principal.' },
    folders: {
      'main/modules/*/handlers': { role: 'handler', description: 'As entradas do IPC.' },
      'main/modules/*/services': { role: 'service', description: 'Os casos de uso.' },
      'shared/contracts': { role: 'contract', description: 'Os contratos do IPC.' },
    },
    packages: { shared: [], main: [], preload: [], renderer: [], primitives: [] },
  },
  tools: {
    quality: { folders: { cli: 'Os comandos da ferramenta.' } },
    lint: { folders: {} },
  },
};

describe('testPackages', () => {
  test('[PACKAG-BUS-U01] the app comes first, then one package per tool, each with its Vitest config if it has one', () => {
    const root = tempRoot({ 'tools/quality/vitest.config.mts': 'export default {};\n' });
    expect(testPackages(root, manifest)).toStrictEqual([
      {
        name: 'app',
        dir: '',
        root,
        vitestConfig: 'vitest.config.mts',
        mutationConfig: 'vitest.config.mts',
      },
      {
        name: 'quality',
        dir: 'tools/quality',
        root: join(root, 'tools/quality'),
        vitestConfig: 'vitest.config.mts',
        mutationConfig: 'vitest.config.mts',
      },
      {
        name: 'lint',
        dir: 'tools/lint',
        root: join(root, 'tools/lint'),
        vitestConfig: undefined,
        mutationConfig: undefined,
      },
    ]);
  });

  test('[PACKAG-BUS-U05] a package with a mutation config mutates by it, whatever its test config', () => {
    const root = tempRoot({
      'vitest.mutation.config.mts': 'export default {};\n',
      'tools/quality/vitest.config.mts': 'export default {};\n',
      'tools/quality/vitest.mutation.config.mts': 'export default {};\n',
      'tools/lint/vitest.mutation.config.mts': 'export default {};\n',
    });
    expect(
      testPackages(root, manifest).map((pkg) => [pkg.name, pkg.vitestConfig, pkg.mutationConfig]),
    ).toStrictEqual([
      ['app', 'vitest.config.mts', 'vitest.mutation.config.mts'],
      ['quality', 'vitest.config.mts', 'vitest.mutation.config.mts'],
      ['lint', undefined, 'vitest.mutation.config.mts'],
    ]);
  });
});

describe('packageFiles', () => {
  test('[PACKAG-BUS-U02] the app targets are the runtime files of roles with logic', () => {
    const root = tempRoot({
      'src/main/index.ts': 'export const app = 1;\n',
      'src/main/loose.ts': 'export const loose = 1;\n',
      'src/main/modules/notes/handlers/read.handler.ts': 'export class ReadHandler {}\n',
      'src/main/modules/notes/services/read.service.ts': 'export const read = 1;\n',
      'src/main/modules/notes/services/read.service.business.unit.spec.ts': 'export const s = 1;\n',
      'src/main/modules/notes/services/types.ts': 'export interface Note { id: string }\n',
      'src/shared/contracts/notes.contract.ts': 'export const notes = 1;\n',
      'vitest.config.mts': 'export default {};\n',
    });
    const [app] = testPackages(root, manifest);
    expect(app && packageFiles(app, manifest)).toStrictEqual({
      targets: [
        { file: 'src/main/modules/notes/handlers/read.handler.ts', handler: true },
        { file: 'src/main/modules/notes/services/read.service.ts', handler: false },
      ],
      specs: ['src/main/modules/notes/services/read.service.business.unit.spec.ts'],
      files: [
        'src/main/index.ts',
        'src/main/loose.ts',
        'src/main/modules/notes/handlers/read.handler.ts',
        'src/main/modules/notes/services/read.service.business.unit.spec.ts',
        'src/main/modules/notes/services/read.service.ts',
        'src/main/modules/notes/services/types.ts',
        'src/shared/contracts/notes.contract.ts',
      ],
    });
  });

  test('[PACKAG-BUS-U03] a tool targets every runtime file of src outside entries and specs', () => {
    const root = tempRoot({
      'tools/quality/src/a.ts': 'export function a() { return 1; }\n',
      'tools/quality/src/a.business.unit.spec.ts': 'export const s = 1;\n',
      'tools/quality/src/entries/cli.ts': 'export const cli = 1;\n',
      'tools/quality/src/x/types.ts': 'export type T = string;\n',
      'tools/quality/src/x/b.tsx': 'export const b = 1;\n',
      'tools/quality/src/x/globals.d.ts': 'export declare const g: number;\n',
      'tools/quality/src/x/notes.md': '# notas\n',
      'tools/quality/src/entries.ts': 'export const entries = 1;\n',
    });
    const [, quality] = testPackages(root, manifest);
    expect(quality && packageFiles(quality, manifest)).toStrictEqual({
      targets: [
        { file: 'src/a.ts', handler: false },
        { file: 'src/entries.ts', handler: false },
        { file: 'src/x/b.tsx', handler: false },
      ],
      specs: ['src/a.business.unit.spec.ts'],
      files: [
        'src/a.business.unit.spec.ts',
        'src/a.ts',
        'src/entries.ts',
        'src/entries/cli.ts',
        'src/x/b.tsx',
        'src/x/globals.d.ts',
        'src/x/notes.md',
        'src/x/types.ts',
      ],
    });
  });

  test('[PACKAG-BUS-U04] a tool without src has nothing', () => {
    const root = tempRoot({ 'tools/lint/package.json': '{}\n' });
    const [, , lint] = testPackages(root, manifest);
    expect(lint && packageFiles(lint, manifest)).toStrictEqual({
      targets: [],
      specs: [],
      files: [],
    });
  });
});
