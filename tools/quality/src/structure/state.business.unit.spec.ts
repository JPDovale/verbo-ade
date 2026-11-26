import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { readSource, type SourceFile } from '../shared/source.js';
import { stateProblems } from './state.js';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function sourceOf(code: string): SourceFile {
  const root = mkdtempSync(join(tmpdir(), 'imago-state-'));
  roots.push(root);
  writeFileSync(join(root, 'x.ts'), code);
  return readSource(root, 'x.ts');
}

function moduleState(kind: string, location: string) {
  return {
    code: 'IMAGO-S009',
    location,
    message: `${kind} no nível do módulo: estado que sobrevive entre chamadas.`,
    hint: 'Use const (com valor imutável) ou passe o estado por parâmetro.',
  };
}

function mutableStatic(location: string) {
  return {
    code: 'IMAGO-S009',
    location,
    message: 'Campo estático mutável: estado que sobrevive entre chamadas.',
    hint: 'Marque como static readonly, ou leve o estado para uma instância injetada.',
  };
}

describe('stateProblems', () => {
  test('[STATE-BUS-U01] let and var at module level are reported, exported or not', () => {
    const source = sourceOf(
      ['let a = 1;', 'var b = 2;', '', 'export let c = 3;', 'export var d = 4;', ''].join('\n'),
    );
    expect(stateProblems(source)).toStrictEqual([
      moduleState('let', 'x.ts:1'),
      moduleState('var', 'x.ts:2'),
      moduleState('let', 'x.ts:4'),
      moduleState('var', 'x.ts:5'),
    ]);
  });

  test('[STATE-BUS-U02] const, functions, lists of exports and inner lets are fine', () => {
    const source = sourceOf(
      [
        'const a = 1;',
        'export const b = 2;',
        'export { a };',
        'export function f() {',
        '  let c = 0;',
        '  var d = 0;',
        '  return c + d;',
        '}',
        'export default f;',
        '',
      ].join('\n'),
    );
    expect(stateProblems(source)).toStrictEqual([]);
  });

  test('[STATE-BUS-U03] a mutable static field is reported in any class, nested ones too', () => {
    const source = sourceOf(
      [
        'export class A {',
        '  static count = 0;',
        '}',
        'function f() {',
        '  return class {',
        '    static cache = new Map();',
        '  };',
        '}',
        '',
      ].join('\n'),
    );
    expect(stateProblems(source)).toStrictEqual([mutableStatic('x.ts:2'), mutableStatic('x.ts:6')]);
  });

  test('[STATE-BUS-U04] static readonly fields, instance fields and static methods are fine', () => {
    const source = sourceOf(
      [
        'export class A {',
        '  static readonly LIMIT = 3;',
        '  count = 0;',
        '  readonly name = "a";',
        '  static make() { return new A(); }',
        '}',
        '',
      ].join('\n'),
    );
    expect(stateProblems(source)).toStrictEqual([]);
  });

  test('[STATE-BUS-U05] module-level state comes before static fields', () => {
    const source = sourceOf(['class A {', '  static n = 0;', '}', 'let b = 1;', ''].join('\n'));
    expect(stateProblems(source)).toStrictEqual([
      moduleState('let', 'x.ts:4'),
      mutableStatic('x.ts:2'),
    ]);
  });

  test('[STATE-BUS-U06] only a named export is unwrapped to its declaration', () => {
    const source: SourceFile = {
      path: 'x.ts',
      code: '',
      program: {
        type: 'Program',
        start: 0,
        end: 0,
        body: [
          {
            type: 'ExportDefaultDeclaration',
            start: 0,
            end: 0,
            declaration: { type: 'VariableDeclaration', kind: 'let', start: 0, end: 0 },
          },
        ],
      },
    };
    expect(stateProblems(source)).toStrictEqual([]);
  });

  test('[STATE-BUS-U07] only the members of a class body are fields', () => {
    const source: SourceFile = {
      path: 'x.ts',
      code: '',
      program: {
        type: 'Program',
        start: 0,
        end: 0,
        body: [{ type: 'PropertyDefinition', static: true, readonly: false, start: 0, end: 0 }],
      },
    };
    expect(stateProblems(source)).toStrictEqual([]);
  });
});
