import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  importsOf,
  isNode,
  isRelative,
  lineOf,
  nameOf,
  nodes,
  packageOf,
  readSource,
  topLevel,
  walk,
  type AstNode,
} from './source.js';

let root = '';

function sourceOf(path: string, code: string): ReturnType<typeof readSource> {
  writeFileSync(join(root, path), code);
  return readSource(root, path);
}

function node(type: string, extra: Record<string, unknown> = {}): AstNode {
  return { type, start: 0, end: 0, ...extra };
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'imago-source-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('isNode', () => {
  test('[SOURCE-BUS-U01] an object with a string type is a node', () => {
    expect(isNode({ type: 'Identifier' })).toBe(true);
  });

  test('[SOURCE-BUS-U02] null, primitives and objects without a string type are not nodes', () => {
    expect(isNode(null)).toBe(false);
    expect(isNode(7)).toBe(false);
    expect(isNode('Identifier')).toBe(false);
    expect(isNode({ type: 1 })).toBe(false);
    expect(isNode({})).toBe(false);
  });

  test('[SOURCE-BUS-U03] a function with a type property is not a node', () => {
    expect(isNode(Object.assign(() => 1, { type: 'Identifier' }))).toBe(false);
  });
});

describe('walk', () => {
  test('[SOURCE-BUS-U04] visits every node in depth, with its ancestors from the root down', () => {
    const leaf = node('Leaf');
    const other = node('Other');
    const middle = node('Middle', { child: leaf });
    const tree = node('Root', { items: [middle, other], name: 'x', count: 2, nothing: null });
    const seen: string[][] = [];
    walk(tree, (visited, ancestors) => {
      seen.push([visited.type, ...ancestors.map((ancestor) => ancestor.type)]);
    });
    expect(seen).toStrictEqual([
      ['Root'],
      ['Middle', 'Root'],
      ['Leaf', 'Root', 'Middle'],
      ['Other', 'Root'],
    ]);
  });

  test('[SOURCE-BUS-U05] an array of nodes is walked item by item, with the given ancestors', () => {
    const parent = node('Parent');
    const seen: string[][] = [];
    walk(
      [node('A'), 'text', node('B')],
      (visited, ancestors) => {
        seen.push([visited.type, ...ancestors.map((ancestor) => ancestor.type)]);
      },
      [parent],
    );
    expect(seen).toStrictEqual([
      ['A', 'Parent'],
      ['B', 'Parent'],
    ]);
  });

  test('[SOURCE-BUS-U06] a value that is not a node is not visited', () => {
    const seen: string[] = [];
    walk({ kind: 'x', child: node('Hidden') }, (visited) => {
      seen.push(visited.type);
    });
    expect(seen).toStrictEqual([]);
  });

  test('[SOURCE-BUS-U07] the root is visited with no ancestors', () => {
    const seen: number[] = [];
    walk(node('Root'), (_visited, ancestors) => {
      seen.push(ancestors.length);
    });
    expect(seen).toStrictEqual([0]);
  });
});

describe('lineOf', () => {
  test('[SOURCE-BUS-U08] the line of an offset counts the line breaks before it', () => {
    const code = 'a\nbc\nd';
    expect(lineOf(code, 0)).toBe(1);
    expect(lineOf(code, 1)).toBe(1);
    expect(lineOf(code, 2)).toBe(2);
    expect(lineOf(code, 4)).toBe(2);
    expect(lineOf(code, 5)).toBe(3);
  });
});

describe('readSource', () => {
  test('[SOURCE-BUS-U09] reads and parses a .ts file relative to the root', () => {
    const source = sourceOf('a.ts', 'const a: number = 1;\n');
    expect(source.path).toBe('a.ts');
    expect(source.code).toBe('const a: number = 1;\n');
    expect(source.program.type).toBe('Program');
    expect(topLevel(source).map((item) => item.type)).toStrictEqual(['VariableDeclaration']);
  });

  test('[SOURCE-BUS-U10] a .tsx file is parsed with JSX', () => {
    const source = sourceOf('a.tsx', 'const a = <div />;\n');
    expect(topLevel(source).map((item) => item.type)).toStrictEqual(['VariableDeclaration']);
  });

  test('[SOURCE-BUS-U11] JSX in a .ts file does not parse', () => {
    expect(() => sourceOf('a.ts', 'const a = <div />;\n')).toThrow('Parse failed');
  });

  test('[SOURCE-BUS-U12] a missing file cannot be read', () => {
    expect(() => readSource(root, 'missing.ts')).toThrow('ENOENT');
  });
});

describe('nodes and topLevel', () => {
  test('[SOURCE-BUS-U13] nodes keeps only the nodes of an array', () => {
    const a = node('A');
    const b = node('B');
    expect(nodes([a, 'x', null, 3, b])).toStrictEqual([a, b]);
  });

  test('[SOURCE-BUS-U14] nodes of something that is not an array is empty', () => {
    expect(nodes('body')).toStrictEqual([]);
    expect(nodes(node('A'))).toStrictEqual([]);
  });

  test('[SOURCE-BUS-U15] topLevel lists the statements of the program body, in order', () => {
    const source = sourceOf('a.ts', "import x from 'x';\nexport const a = x;\nfunction f() {}\n");
    expect(topLevel(source).map((item) => item.type)).toStrictEqual([
      'ImportDeclaration',
      'ExportNamedDeclaration',
      'FunctionDeclaration',
    ]);
  });
});

describe('nameOf', () => {
  test('[SOURCE-BUS-U16] the name of an identifier', () => {
    expect(nameOf(node('Identifier', { name: 'value' }))).toBe('value');
  });

  test('[SOURCE-BUS-U17] other nodes, nameless identifiers and non-nodes have no name', () => {
    expect(nameOf(node('Literal', { name: 'value' }))).toBeUndefined();
    expect(nameOf(node('Identifier', { name: 1 }))).toBeUndefined();
    expect(nameOf(node('Identifier'))).toBeUndefined();
    expect(nameOf('value')).toBeUndefined();
  });
});

describe('importsOf', () => {
  test('[SOURCE-BUS-U27] a reexport whose names are all types is type-only', () => {
    const source = sourceOf(
      'a.ts',
      ["export { type A, type B } from './types';", "export { type C, D } from './mixed';"].join(
        '\n',
      ),
    );
    expect(importsOf(source)).toStrictEqual([
      { specifier: './types', line: 1, typeOnly: true },
      { specifier: './mixed', line: 2, typeOnly: false },
    ]);
  });

  test('[SOURCE-BUS-U18] imports, reexports and fixed dynamic imports, with their lines', () => {
    const source = sourceOf(
      'a.ts',
      [
        "import x from 'a';",
        "import 'b';",
        "export { y } from './c';",
        "export * from '@s/d';",
        "const z = import('e');",
        'export const w = 1;',
        'const v = import(z);',
        'const u = import(`f`);',
        'const t = import(1);',
        'export { x };',
      ].join('\n'),
    );
    expect(importsOf(source)).toStrictEqual([
      { specifier: 'a', line: 1, typeOnly: false },
      { specifier: 'b', line: 2, typeOnly: false },
      { specifier: './c', line: 3, typeOnly: false },
      { specifier: '@s/d', line: 4, typeOnly: false },
      { specifier: 'e', line: 5, typeOnly: false },
    ]);
  });

  test('[SOURCE-BUS-U19] type-only imports and exports do not exist at runtime', () => {
    const source = sourceOf(
      'a.ts',
      [
        "import type { A } from 'a';",
        "import { type B, type C } from 'b';",
        "export type { D } from 'c';",
        "export type * from 'd';",
      ].join('\n'),
    );
    expect(importsOf(source)).toStrictEqual([
      { specifier: 'a', line: 1, typeOnly: true },
      { specifier: 'b', line: 2, typeOnly: true },
      { specifier: 'c', line: 3, typeOnly: true },
      { specifier: 'd', line: 4, typeOnly: true },
    ]);
  });

  test('[SOURCE-BUS-U20] an import with one runtime name is a runtime import', () => {
    const source = sourceOf(
      'a.ts',
      "import { type A, B } from 'a';\nimport C, { type D } from 'b';",
    );
    expect(importsOf(source)).toStrictEqual([
      { specifier: 'a', line: 1, typeOnly: false },
      { specifier: 'b', line: 2, typeOnly: false },
    ]);
  });

  test('[SOURCE-BUS-U21] a file without imports has none', () => {
    expect(importsOf(sourceOf('a.ts', 'export const a = 1;\n'))).toStrictEqual([]);
  });

  test('[SOURCE-BUS-U22] only import and export nodes count, whatever source they carry', () => {
    const program = node('Program', {
      body: [node('CustomStatement', { source: node('Literal', { value: 'fake' }) })],
    });
    expect(importsOf({ path: 'a.ts', code: '', program })).toStrictEqual([]);
  });
});

describe('packageOf', () => {
  test('[SOURCE-BUS-U23] a scoped import belongs to the scope and its first name', () => {
    expect(packageOf('@scope/x/y')).toBe('@scope/x');
    expect(packageOf('@scope/x')).toBe('@scope/x');
  });

  test('[SOURCE-BUS-U24] an unscoped import belongs to its first name', () => {
    expect(packageOf('zod/v4/core')).toBe('zod');
    expect(packageOf('zod')).toBe('zod');
    expect(packageOf('node:fs')).toBe('node:fs');
    expect(packageOf('a/@b')).toBe('a');
  });
});

describe('isRelative', () => {
  test('[SOURCE-BUS-U25] imports starting with a dot are relative', () => {
    expect(isRelative('./x')).toBe(true);
    expect(isRelative('../x')).toBe(true);
  });

  test('[SOURCE-BUS-U26] package imports are not relative', () => {
    expect(isRelative('zod')).toBe(false);
    expect(isRelative('x/.')).toBe(false);
  });
});
