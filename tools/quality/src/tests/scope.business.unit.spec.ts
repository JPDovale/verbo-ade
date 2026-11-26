import { describe, expect, test } from 'vitest';
import { affectedFiles } from './scope.js';

const KIT = 'tools/kit';

describe('affectedFiles', () => {
  test('[SCOPE-BUS-U01] all stays all', () => {
    expect(affectedFiles(KIT, 'all')).toBe('all');
  });

  test('[SCOPE-BUS-U02] a shared file at the root of the repository runs every spec of every package', () => {
    const shared = [
      'package.json',
      'pnpm-lock.yaml',
      'pnpm-workspace.yaml',
      'tsconfig.base.json',
      '.quality/quality.json',
    ];
    expect(shared.map((file) => affectedFiles(KIT, new Set(['src/a.ts', file])))).toStrictEqual([
      'all',
      'all',
      'all',
      'all',
      'all',
    ]);
    expect(affectedFiles('', new Set(['tools/kit/package.json', 'src/a.ts']))).toStrictEqual([
      'src/a.ts',
    ]);
  });

  test('[SCOPE-BUS-U03] a config at the root of the package runs every spec of that package', () => {
    const configs = [
      'vitest.config.mts',
      'vitest.mutation.config.mts',
      'tsconfig.json',
      'tsconfig.spec.json',
      'package.json',
    ];
    expect(
      configs.map((file) => affectedFiles(KIT, new Set([`${KIT}/src/a.ts`, `${KIT}/${file}`]))),
    ).toStrictEqual(['all', 'all', 'all', 'all', 'all']);
    expect(affectedFiles('', new Set(['tsconfig.node.json']))).toBe('all');
  });

  test('[SCOPE-BUS-U04] lookalikes of the configs, or configs of another package, are not configs', () => {
    const changed = new Set([
      `${KIT}/docs/package.json`,
      `${KIT}/tsconfig.json.bak`,
      `${KIT}/old-vitest.config.mts`,
      'tools/other/vitest.config.mts',
      `${KIT}/src/b.ts`,
    ]);
    expect(affectedFiles(KIT, changed)).toStrictEqual(['src/b.ts']);
  });

  test('[SCOPE-BUS-U05] the app is everything outside tools/, and a tool only its own folder, without the prefix', () => {
    const changed = new Set([
      'src/main/index.ts',
      `${KIT}/src/b.ts`,
      'tools/kitchen/src/c.ts',
      'tools/kat/src/c.ts',
      'tools/other/src/d.ts',
    ]);
    expect(affectedFiles('', changed)).toStrictEqual(['src/main/index.ts']);
    expect(affectedFiles(KIT, changed)).toStrictEqual(['src/b.ts']);
  });

  test('[SCOPE-BUS-U06] only the code files of src count, sorted', () => {
    const changed = new Set([
      `${KIT}/src/z/last.tsx`,
      `${KIT}/src/a.ts`,
      `${KIT}/src/data.json`,
      `${KIT}/src/notes.md`,
      `${KIT}/scripts/run.ts`,
      `${KIT}/README.md`,
      `${KIT}/docs/src/x.ts`,
      `${KIT}/src/a.ts.map`,
      `${KIT}/src/m/mid.ts`,
    ]);
    expect(affectedFiles(KIT, changed)).toStrictEqual([
      'src/a.ts',
      'src/m/mid.ts',
      'src/z/last.tsx',
    ]);
  });

  test('[SCOPE-BUS-U07] nothing of the package changed means no spec to run', () => {
    expect(affectedFiles(KIT, new Set(['src/a.ts', 'tools/other/src/b.ts']))).toStrictEqual([]);
    expect(affectedFiles('', new Set())).toStrictEqual([]);
  });
});
