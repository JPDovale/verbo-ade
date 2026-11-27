import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { readSource, type SourceFile } from '../shared/source.js';
import { elseIfProblems } from './branches.js';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function sourceOf(code: string): SourceFile {
  const root = mkdtempSync(join(tmpdir(), 'verbo-branches-'));
  roots.push(root);
  writeFileSync(join(root, 'x.ts'), code);
  return readSource(root, 'x.ts');
}

function chainAt(location: string) {
  return {
    code: 'VERBO-S012',
    location,
    message: 'Cadeia de else if.',
    hint: 'Use retornos antecipados, um mapa (objeto/Map) ou funções separadas.',
  };
}

describe('elseIfProblems', () => {
  test('[BRANCH-BUS-U01] a chain of else if is reported once, at its first if', () => {
    const source = sourceOf(
      [
        'export function f(a: number) {',
        '  if (a === 1) return 1;',
        '  else if (a === 2) return 2;',
        '  else if (a === 3) return 3;',
        '  else return 4;',
        '}',
        '',
      ].join('\n'),
    );
    expect(elseIfProblems(source)).toStrictEqual([chainAt('x.ts:2')]);
  });

  test('[BRANCH-BUS-U02] each separate chain is reported, nested ones included', () => {
    const source = sourceOf(
      [
        'if (a) {',
        '  if (b) {}',
        '  else if (c) {}',
        '} else if (d) {}',
        '',
        'if (e) {} else if (f) {}',
        '',
      ].join('\n'),
    );
    expect(elseIfProblems(source)).toStrictEqual([
      chainAt('x.ts:1'),
      chainAt('x.ts:2'),
      chainAt('x.ts:6'),
    ]);
  });

  test('[BRANCH-BUS-U03] an if without else, or with a plain else block, is fine', () => {
    const source = sourceOf(
      ['if (a) {}', 'if (b) {} else {}', 'if (c) {} else { if (d) {} }', ''].join('\n'),
    );
    expect(elseIfProblems(source)).toStrictEqual([]);
  });

  test('[BRANCH-BUS-U04] a chain at the root of the tree is reported', () => {
    const source: SourceFile = {
      path: 'x.ts',
      code: '',
      program: {
        type: 'IfStatement',
        start: 0,
        end: 0,
        alternate: { type: 'IfStatement', start: 0, end: 0, alternate: null },
      },
    };
    expect(elseIfProblems(source)).toStrictEqual([chainAt('x.ts:1')]);
  });

  test('[BRANCH-BUS-U05] only an if statement starts a chain', () => {
    const source: SourceFile = {
      path: 'x.ts',
      code: '',
      program: {
        type: 'ConditionalExpression',
        start: 0,
        end: 0,
        alternate: { type: 'IfStatement', start: 0, end: 0, alternate: null },
      },
    };
    expect(elseIfProblems(source)).toStrictEqual([]);
  });
});
