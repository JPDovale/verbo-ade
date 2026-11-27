import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { readSource, type AstNode, type SourceFile } from '../shared/source.js';
import { globalReads, memberPath, memberReads } from './references.js';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function sourceOf(code: string): SourceFile {
  const root = mkdtempSync(join(tmpdir(), 'verbo-references-'));
  roots.push(root);
  writeFileSync(join(root, 'x.ts'), code);
  return readSource(root, 'x.ts');
}

const A = { type: 'Identifier', name: 'a', start: 0, end: 1 };
const B = { type: 'Identifier', name: 'b', start: 2, end: 3 };

function member(fields: Readonly<Record<string, unknown>>): AstNode {
  return {
    type: 'MemberExpression',
    computed: false,
    object: A,
    property: B,
    start: 0,
    end: 3,
    ...fields,
  };
}

const PROCESS = new Set(['process']);

describe('globalReads', () => {
  test('[REFERE-BUS-U01] reports each read of a listed global with its line', () => {
    const source = sourceOf('const a = process.argv;\n\nconst b = process;\nconst c = window;\n');
    expect(globalReads(source, PROCESS)).toStrictEqual([
      { name: 'process', line: 1 },
      { name: 'process', line: 3 },
    ]);
  });

  test('[REFERE-BUS-U02] reads several globals at once and ignores the unlisted ones', () => {
    const source = sourceOf('window.x = document.title;\nnavigator.y;\n');
    expect(globalReads(source, new Set(['window', 'document']))).toStrictEqual([
      { name: 'window', line: 1 },
      { name: 'document', line: 1 },
    ]);
  });

  test('[REFERE-BUS-U03] a non-computed property name is not a read, a computed one is', () => {
    const source = sourceOf('a.process;\na[process];\nprocess.b;\n');
    expect(globalReads(source, PROCESS)).toStrictEqual([
      { name: 'process', line: 2 },
      { name: 'process', line: 3 },
    ]);
  });

  test('[REFERE-BUS-U04] object keys are names, computed keys and values are reads', () => {
    const source = sourceOf(
      'const o = {\n  process: 1,\n  [process]: 2,\n  x: process,\n  process,\n};\n',
    );
    expect(globalReads(source, PROCESS)).toStrictEqual([
      { name: 'process', line: 3 },
      { name: 'process', line: 4 },
      { name: 'process', line: 5 },
    ]);
  });

  test('[REFERE-BUS-U05] class members and signatures named like the global are not reads', () => {
    const source = sourceOf(
      [
        'class A {',
        '  process = 1;',
        '  process() {}',
        '  [process] = 2;',
        '}',
        'abstract class B {',
        '  abstract process: number;',
        '  abstract process(): void;',
        '}',
        'interface C {',
        '  process: string;',
        '  process(): void;',
        '}',
        '',
      ].join('\n'),
    );
    expect(globalReads(source, PROCESS)).toStrictEqual([{ name: 'process', line: 4 }]);
  });

  test('[REFERE-BUS-U06] imports, exports, qualified type names and labels are names', () => {
    const source = sourceOf(
      [
        "import { process } from 'a';",
        "import process2 from 'b';",
        "import * as process3 from 'c';",
        'export { process };',
        'type T = process.Foo;',
        'process: while (true) {}',
        '',
      ].join('\n'),
    );
    expect(globalReads(source, new Set(['process', 'process2', 'process3', 'Foo']))).toStrictEqual(
      [],
    );
  });

  test('[REFERE-BUS-U07] an identifier at the root of the tree is a read', () => {
    const source: SourceFile = {
      path: 'src/x.ts',
      code: 'process',
      program: { type: 'Identifier', name: 'process', start: 0, end: 7 },
    };
    expect(globalReads(source, PROCESS)).toStrictEqual([{ name: 'process', line: 1 }]);
  });

  test('[REFERE-BUS-U08] only identifiers count, even when another node carries the name', () => {
    const source: SourceFile = {
      path: 'src/x.ts',
      code: 'process',
      program: { type: 'JSXIdentifier', name: 'process', start: 0, end: 7 },
    };
    expect(globalReads(source, PROCESS)).toStrictEqual([]);
  });

  test('[REFERE-BUS-U24] the filter sees the ancestors of each read and drops the ones it refuses', () => {
    const source = sourceOf('process.a;\nfunction f() {\n  return process.b;\n}\n');
    const seen: string[][] = [];
    const outsideFunctions = (ancestors: readonly AstNode[]) => {
      seen.push(ancestors.map((node) => node.type));
      return !ancestors.some((node) => node.type === 'FunctionDeclaration');
    };
    expect(globalReads(source, PROCESS, outsideFunctions)).toStrictEqual([
      { name: 'process', line: 1 },
    ]);
    expect(seen).toStrictEqual([
      ['Program', 'ExpressionStatement', 'MemberExpression'],
      ['Program', 'FunctionDeclaration', 'BlockStatement', 'ReturnStatement', 'MemberExpression'],
    ]);
  });

  test('[REFERE-BUS-U25] the filter is asked only about reads of listed, undeclared globals', () => {
    const source = sourceOf('const window = 1;\nwindow;\ndocument;\na.process;\n');
    const seen: number[] = [];
    const counts = (ancestors: readonly AstNode[]) => {
      seen.push(ancestors.length);
      return true;
    };
    expect(globalReads(source, new Set(['window', 'process']), counts)).toStrictEqual([]);
    expect(seen).toStrictEqual([]);
  });

  test('[REFERE-BUS-U15] a local variable named like the global is not a read of it', () => {
    const source = sourceOf('const document = load();\ndocument.title;\nwindow.x;\n');
    expect(globalReads(source, new Set(['document', 'window']))).toStrictEqual([
      { name: 'window', line: 3 },
    ]);
  });

  test('[REFERE-BUS-U16] parameters of functions, function expressions and arrows are not reads', () => {
    const source = sourceOf(
      [
        'function f(process) { return process; }',
        'const g = function (window) { return window; };',
        'const h = (navigator) => navigator;',
        'location;',
        '',
      ].join('\n'),
    );
    expect(
      globalReads(source, new Set(['process', 'window', 'navigator', 'location'])),
    ).toStrictEqual([{ name: 'location', line: 4 }]);
  });

  test('[REFERE-BUS-U17] parameters of abstract methods, declared functions and parameter properties are not reads', () => {
    const source = sourceOf(
      [
        'abstract class A {',
        '  abstract run(process: string): void;',
        '}',
        'declare function f(window: string): void;',
        'class B {',
        '  constructor(private readonly navigator: string) {}',
        '}',
        'process; window; navigator; location;',
        '',
      ].join('\n'),
    );
    expect(
      globalReads(source, new Set(['process', 'window', 'navigator', 'location'])),
    ).toStrictEqual([{ name: 'location', line: 8 }]);
  });

  test('[REFERE-BUS-U18] names bound by destructuring are not reads, the keys and the source still are', () => {
    const source = sourceOf(
      ['const { a, b: c, ...d } = x;', 'const [e, , ...f] = y;', 'a; b; c; d; e; f;', ''].join(
        '\n',
      ),
    );
    expect(globalReads(source, new Set(['a', 'b', 'c', 'd', 'e', 'f', 'x', 'y']))).toStrictEqual([
      { name: 'x', line: 1 },
      { name: 'y', line: 2 },
      { name: 'b', line: 3 },
    ]);
  });

  test('[REFERE-BUS-U19] names with a default value are not reads, the default still is', () => {
    const source = sourceOf(
      ['function f(p = 1) {}', 'const { q = window } = {};', 'p; q; window;', ''].join('\n'),
    );
    expect(globalReads(source, new Set(['p', 'q', 'window']))).toStrictEqual([
      { name: 'window', line: 2 },
      { name: 'window', line: 3 },
    ]);
  });

  test('[REFERE-BUS-U20] the parameter of a catch is not a read, a catch without one is fine', () => {
    const source = sourceOf(
      ['try {} catch (process) { process; }', 'try {} catch { window; }', ''].join('\n'),
    );
    expect(globalReads(source, new Set(['process', 'window']))).toStrictEqual([
      { name: 'window', line: 2 },
    ]);
  });

  test('[REFERE-BUS-U21] the names of declared functions and classes are not reads', () => {
    const source = sourceOf(
      [
        'function process() {}',
        'class window {}',
        'process();',
        'new window();',
        'document;',
        '',
      ].join('\n'),
    );
    expect(globalReads(source, new Set(['process', 'window', 'document']))).toStrictEqual([
      { name: 'document', line: 5 },
    ]);
  });

  test('[REFERE-BUS-U22] only identifiers bind names, even when another node in the pattern carries the name', () => {
    const source: SourceFile = {
      path: 'src/x.ts',
      code: 'process',
      program: {
        type: 'VariableDeclarator',
        id: { type: 'JSXIdentifier', name: 'process', start: 0, end: 7 },
        init: { type: 'Identifier', name: 'process', start: 0, end: 7 },
        start: 0,
        end: 7,
      },
    };
    expect(globalReads(source, PROCESS)).toStrictEqual([{ name: 'process', line: 1 }]);
  });

  test('[REFERE-BUS-U23] an id or a param on a node that declares nothing is still a read', () => {
    const source: SourceFile = {
      path: 'src/x.ts',
      code: 'process\nwindow',
      program: {
        type: 'Program',
        body: [
          {
            type: 'ClassExpression',
            id: { type: 'Identifier', name: 'process', start: 0, end: 7 },
            start: 0,
            end: 7,
          },
          {
            type: 'ExpressionStatement',
            param: { type: 'Identifier', name: 'window', start: 8, end: 14 },
            start: 8,
            end: 14,
          },
        ],
        start: 0,
        end: 14,
      },
    };
    expect(globalReads(source, new Set(['process', 'window']))).toStrictEqual([
      { name: 'process', line: 1 },
      { name: 'window', line: 2 },
    ]);
  });
});

describe('memberPath', () => {
  test('[REFERE-BUS-U09] a.b between identifiers is the pair of names', () => {
    expect(memberPath(member({}))).toStrictEqual(['a', 'b']);
  });

  test('[REFERE-BUS-U10] a computed member or another node has no path', () => {
    expect(memberPath(member({ computed: true }))).toBeUndefined();
    expect(memberPath(member({ type: 'CallExpression' }))).toBeUndefined();
  });

  test('[REFERE-BUS-U11] an object or property that is not a node has no path', () => {
    expect(memberPath(member({ object: { name: 'a' } }))).toBeUndefined();
    expect(memberPath(member({ property: { name: 'b' } }))).toBeUndefined();
  });

  test('[REFERE-BUS-U12] an object or property without a name has no path', () => {
    expect(
      memberPath(member({ object: { type: 'ThisExpression', start: 0, end: 4 } })),
    ).toBeUndefined();
    expect(
      memberPath(member({ property: { type: 'Literal', value: 'b', start: 2, end: 3 } })),
    ).toBeUndefined();
  });
});

describe('memberReads', () => {
  test('[REFERE-BUS-U13] reports each listed a.b with its line', () => {
    const source = sourceOf('const a = process.env.X;\nprocess.argv;\n\nwindow.verbo.call();\n');
    expect(memberReads(source, new Set(['process.env', 'window.verbo']))).toStrictEqual([
      { name: 'process.env', line: 1 },
      { name: 'window.verbo', line: 4 },
    ]);
  });

  test('[REFERE-BUS-U14] computed, nested and this-based members do not match', () => {
    const source = sourceOf("process['env'];\nprocess[env];\nthis.env;\na.process.env;\n");
    expect(memberReads(source, new Set(['process.env', 'this.env']))).toStrictEqual([]);
  });
});
