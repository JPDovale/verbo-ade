import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { readSource, walk, type AstNode, type SourceFile } from '../shared/source.js';
import { casesOf, modifierOf } from './cases.js';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function sourceOf(code: string): SourceFile {
  const dir = mkdtempSync(join(tmpdir(), 'imago-cases-'));
  dirs.push(dir);
  writeFileSync(join(dir, 'x.spec.ts'), code);
  return readSource(dir, 'x.spec.ts');
}

function idsOf(titles: readonly string[]): (string | undefined)[] {
  const code = titles.map((title) => `test(${JSON.stringify(title)}, () => {});`).join('\n');
  return casesOf(sourceOf(code)).map((item) => item.id);
}

function modifiers(code: string): (string | undefined)[] {
  const found: (string | undefined)[] = [];
  walk(sourceOf(code).program, (node: AstNode) => {
    found.push(modifierOf(node));
  });
  return found.filter((name) => name !== undefined);
}

describe('casesOf', () => {
  test('[CASES-BUS-U01] reads each test call with its title, ID, line and assertions', () => {
    const code = [
      "import { expect, test } from 'vitest';",
      "test('[AB-BUS-U01] soma', () => {",
      '  expect(1 + 1).toBe(2);',
      '  expect(2).toBe(2);',
      '});',
      '',
      "test('[AB-BUS-U02] nada', () => {});",
    ].join('\n');
    expect(casesOf(sourceOf(code))).toStrictEqual([
      { title: '[AB-BUS-U01] soma', id: 'AB-BUS-U01', line: 2, assertions: 2 },
      { title: '[AB-BUS-U02] nada', id: 'AB-BUS-U02', line: 7, assertions: 0 },
    ]);
  });

  test('[CASES-BUS-U02] a file without test calls has no cases', () => {
    const code = [
      "it('[AB-BUS-U01] x', () => { expect(1).toBe(1); });",
      "new test('[AB-BUS-U02] y', () => {});",
      "suite.test('[AB-BUS-U03] z', () => {});",
    ].join('\n');
    expect(casesOf(sourceOf(code))).toStrictEqual([]);
  });

  test('[CASES-BUS-U03] a template title without expressions is read, one with them is not', () => {
    const code = [
      'test(`[AB-BUS-U01] modelo`, () => {});',
      'test(`[AB-BUS-U02] ${nome}`, () => {});',
    ].join('\n');
    expect(casesOf(sourceOf(code))).toStrictEqual([
      { title: '[AB-BUS-U01] modelo', id: 'AB-BUS-U01', line: 1, assertions: 0 },
      { title: '', id: undefined, line: 2, assertions: 0 },
    ]);
  });

  test('[CASES-BUS-U04] a title that is not text is empty', () => {
    const code = ['test(7, () => {});', 'test(nome, () => {});', 'test();'].join('\n');
    expect(casesOf(sourceOf(code))).toStrictEqual([
      { title: '', id: undefined, line: 1, assertions: 0 },
      { title: '', id: undefined, line: 2, assertions: 0 },
      { title: '', id: undefined, line: 3, assertions: 0 },
    ]);
  });

  test('[CASES-BUS-U05] only expect calls in the body count, expect.* helpers do not', () => {
    const code = [
      'test(String(expect(0), expect(1)), () => {',
      '  expect.assertions(1);',
      '  expect(a).toBe(b);',
      '  expect.soft(c);',
      '  new expect(d);',
      '});',
    ].join('\n');
    expect(casesOf(sourceOf(code))[0]?.assertions).toBe(1);
  });

  test('[CASES-BUS-U06] cases nested in describe blocks are found in file order', () => {
    const code = [
      "describe('a', () => {",
      "  test('[AB-BUS-U02] dois', () => { expect(x).toBe(1); });",
      '});',
      "test('[AB-BUS-U01] um', () => {});",
    ].join('\n');
    expect(
      casesOf(sourceOf(code)).map((item) => [item.id, item.line, item.assertions]),
    ).toStrictEqual([
      ['AB-BUS-U02', 2, 1],
      ['AB-BUS-U01', 4, 0],
    ]);
  });

  test('[CASES-BUS-U07] a valid ID has a code, a category of three letters, U or E and two digits', () => {
    expect(
      idsOf(['[A1B2C3-BUS-U01] x', '[X-VAL-E99] y', '[ZZ-CTR-U10] teste longo', '[Q9-ABC-E00] z']),
    ).toStrictEqual(['A1B2C3-BUS-U01', 'X-VAL-E99', 'ZZ-CTR-U10', 'Q9-ABC-E00']);
  });

  test('[CASES-BUS-U08] malformed IDs are not IDs', () => {
    expect(
      idsOf([
        'x [AB-BUS-U01] y',
        '[ab-BUS-U01] y',
        '[-BUS-U01] y',
        '[AB_C-BUS-U01] y',
        '[AB-BU-U01] y',
        '[AB-BUSS-U01] y',
        '[AB-bus-U01] y',
        '[AB-B1S-U01] y',
        '[AB-BUS-X01] y',
        '[AB-BUS-u01] y',
        '[AB-BUS-U1] y',
        '[AB-BUS-U001] y',
        '[AB-BUS-UAB] y',
        '[AB-BUS-U01]',
        '[AB-BUS-U01] ',
        '[AB-BUS-U01]  y',
        '[AB-BUS-U01]y',
        '(AB-BUS-U01) y',
        'AB-BUS-U01 y',
      ]),
    ).toStrictEqual(Array.from({ length: 19 }));
  });
});

describe('modifierOf', () => {
  test('[CASES-BUS-U09] names the modifier of test, it and describe', () => {
    expect(
      modifiers('test.skip(a); it.only(b); describe.todo(c); test.each(d); describe.skipIf(e);'),
    ).toStrictEqual(['skip', 'only', 'todo', 'each', 'skipIf']);
  });

  test('[CASES-BUS-U10] other objects, computed members and plain calls have no modifier', () => {
    expect(
      modifiers("suite.skip(a); foo.only(b); test['skip'](c); test(d); skip(e);"),
    ).toStrictEqual([]);
  });
});
