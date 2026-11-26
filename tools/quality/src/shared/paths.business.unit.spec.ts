import { describe, expect, test } from 'vitest';
import { camel, KEBAB, pascal, resolveImport, stemOf } from './paths.js';

describe('resolveImport', () => {
  test('[PATHS-BUS-U01] a relative import reaches the .ts file next to the importer', () => {
    expect(resolveImport('src/a/b.ts', './x', new Set(['src/a/x.ts']))).toBe('src/a/x.ts');
  });

  test('[PATHS-BUS-U02] a parent import walks up the folders', () => {
    expect(resolveImport('src/a/b.ts', '../c/x', new Set(['src/c/x.ts']))).toBe('src/c/x.ts');
  });

  test('[PATHS-BUS-U03] the ESM .js extension reaches the .ts file', () => {
    expect(resolveImport('src/a/b.ts', './x.js', new Set(['src/a/x.ts']))).toBe('src/a/x.ts');
  });

  test('[PATHS-BUS-U04] the ESM .js extension reaches the .tsx file', () => {
    expect(resolveImport('src/a/b.ts', './x.js', new Set(['src/a/x.tsx']))).toBe('src/a/x.tsx');
  });

  test('[PATHS-BUS-U05] a real .js file wins over the .ts one', () => {
    expect(resolveImport('src/a/b.ts', './x.js', new Set(['src/a/x.ts', 'src/a/x.js']))).toBe(
      'src/a/x.js',
    );
  });

  test('[PATHS-BUS-U06] the exact file wins over the added extensions', () => {
    expect(resolveImport('src/a/b.ts', './x.css', new Set(['src/a/x.css.ts', 'src/a/x.css']))).toBe(
      'src/a/x.css',
    );
  });

  test('[PATHS-BUS-U07] .ts wins over .tsx', () => {
    expect(resolveImport('src/b.ts', './x', new Set(['src/x.tsx', 'src/x.ts']))).toBe('src/x.ts');
  });

  test('[PATHS-BUS-U08] a folder import reaches its index.ts', () => {
    expect(resolveImport('src/b.ts', './x', new Set(['src/x/index.ts']))).toBe('src/x/index.ts');
  });

  test('[PATHS-BUS-U09] a folder import reaches its index.tsx', () => {
    expect(resolveImport('src/b.ts', './x', new Set(['src/x/index.tsx']))).toBe('src/x/index.tsx');
  });

  test('[PATHS-BUS-U10] index.ts wins over index.tsx', () => {
    expect(resolveImport('src/b.ts', './x', new Set(['src/x/index.tsx', 'src/x/index.ts']))).toBe(
      'src/x/index.ts',
    );
  });

  test('[PATHS-BUS-U11] a relative import to a missing file reaches nothing', () => {
    expect(resolveImport('src/a/b.ts', './x', new Set(['src/a/y.ts']))).toBeUndefined();
  });

  test('[PATHS-BUS-U12] a package import is never a project file', () => {
    expect(resolveImport('src/a/b.ts', 'zod', new Set(['src/a/zod.ts', 'zod']))).toBeUndefined();
  });

  test('[PATHS-BUS-U13] only a trailing .js is dropped', () => {
    expect(resolveImport('src/b.ts', './abcd', new Set(['src/a.ts']))).toBeUndefined();
    expect(resolveImport('src/b.ts', './x.json', new Set(['src/x.json.ts']))).toBe('src/x.json.ts');
    expect(resolveImport('src/b.ts', './x.json', new Set(['src/x.ts']))).toBeUndefined();
  });
});

describe('stemOf', () => {
  test('[PATHS-BUS-U14] the stem is the file name before the extension', () => {
    expect(stemOf('a/b/c.ts')).toBe('c');
  });

  test('[PATHS-BUS-U15] the stem stops at the first dot', () => {
    expect(stemOf('src/use-x.hook.ts')).toBe('use-x');
  });

  test('[PATHS-BUS-U16] a name without a dot is its own stem', () => {
    expect(stemOf('a/Makefile')).toBe('Makefile');
  });

  test('[PATHS-BUS-U17] a dot file has an empty stem', () => {
    expect(stemOf('a/.env')).toBe('');
  });
});

describe('pascal and camel', () => {
  test('[PATHS-BUS-U18] kebab-case becomes PascalCase', () => {
    expect(pascal('kebab-case-name')).toBe('KebabCaseName');
  });

  test('[PATHS-BUS-U19] a single word only gets its first letter up', () => {
    expect(pascal('notes')).toBe('Notes');
  });

  test('[PATHS-BUS-U20] kebab-case becomes camelCase', () => {
    expect(camel('kebab-case-name')).toBe('kebabCaseName');
  });

  test('[PATHS-BUS-U21] a single word stays as it is in camelCase', () => {
    expect(camel('notes')).toBe('notes');
  });

  test('[PATHS-BUS-U22] an empty name stays empty', () => {
    expect(pascal('')).toBe('');
    expect(camel('')).toBe('');
  });
});

describe('KEBAB', () => {
  test('[PATHS-BUS-U23] lowercase words and digits joined by single dashes are kebab-case', () => {
    expect(KEBAB.test('a')).toBe(true);
    expect(KEBAB.test('notes')).toBe(true);
    expect(KEBAB.test('az09-b')).toBe(true);
    expect(KEBAB.test('a-bc-def')).toBe(true);
    expect(KEBAB.test('z9')).toBe(true);
  });

  test('[PATHS-BUS-U24] uppercase, underscores, dots and empty names are not kebab-case', () => {
    expect(KEBAB.test('Notes')).toBe(false);
    expect(KEBAB.test('notesX')).toBe(false);
    expect(KEBAB.test('a_b')).toBe(false);
    expect(KEBAB.test('a.b')).toBe(false);
    expect(KEBAB.test('')).toBe(false);
  });

  test('[PATHS-BUS-U25] leading, trailing or doubled dashes are not kebab-case', () => {
    expect(KEBAB.test('-a')).toBe(false);
    expect(KEBAB.test('a-')).toBe(false);
    expect(KEBAB.test('a--b')).toBe(false);
    expect(KEBAB.test('-')).toBe(false);
  });
});
