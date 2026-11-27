import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { readSource, type SourceFile } from '../shared/source.js';
import { purityProblems } from './purity.js';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function sourceOf(lines: readonly string[]): SourceFile {
  const root = mkdtempSync(join(tmpdir(), 'verbo-purity-'));
  roots.push(root);
  writeFileSync(join(root, 'clock.ts'), `${lines.join('\n')}\n`);
  return { ...readSource(root, 'clock.ts'), path: 'src/main/x.ts' };
}

const HINT =
  'Injete um provider (Clock, IdGenerator, Scheduler) para o código ser determinístico nos testes.';

function impure(what: string, line: number) {
  return {
    code: 'VERBO-S011',
    location: `src/main/x.ts:${line}`,
    message: `${what}: relógio, aleatoriedade ou timer lido direto.`,
    hint: HINT,
  };
}

describe('purityProblems', () => {
  test('[PURITY-BUS-U01] code without clock, randomness or timers has no problem', () => {
    const source = sourceOf([
      'const a = Math.max(1, 2);',
      'const b = Date.parse("2020-01-01");',
      'const c = new Map();',
      'const d = performance.mark("x");',
      'export const e = [a, b, c, d];',
    ]);
    expect(purityProblems(source)).toStrictEqual([]);
  });

  test('[PURITY-BUS-U02] new Date() is reported with its line, with or without arguments', () => {
    const source = sourceOf([
      'const a = 1;',
      'const now = new Date();',
      'const then = new Date(0);',
    ]);
    expect(purityProblems(source)).toStrictEqual([
      impure('new Date()', 2),
      impure('new Date()', 3),
    ]);
  });

  test('[PURITY-BUS-U03] each clock and randomness call is reported by its name', () => {
    const source = sourceOf([
      'const a = Date.now();',
      'const b = Math.random();',
      'const c = performance.now();',
      'const d = crypto.randomUUID();',
      'const e = crypto.getRandomValues(new Uint8Array(1));',
    ]);
    expect(purityProblems(source)).toStrictEqual([
      impure('Date.now()', 1),
      impure('Math.random()', 2),
      impure('performance.now()', 3),
      impure('crypto.randomUUID()', 4),
      impure('crypto.getRandomValues()', 5),
    ]);
  });

  test('[PURITY-BUS-U04] a reference that is not called, or a call on another object, is not reported', () => {
    const source = sourceOf([
      'const a = Date.now;',
      'const b = clock.now();',
      'const c = new clock.Date();',
      'const d = random();',
      'const e = new Clock();',
    ]);
    expect(purityProblems(source)).toStrictEqual([]);
  });

  test('[PURITY-BUS-U05] every read of a global timer is reported after the calls', () => {
    const source = sourceOf([
      'setTimeout(run, 1);',
      'const a = Date.now();',
      'const t = setInterval;',
      'setImmediate(run);',
    ]);
    expect(purityProblems(source)).toStrictEqual([
      impure('Date.now()', 2),
      impure('setTimeout', 1),
      impure('setInterval', 3),
      impure('setImmediate', 4),
    ]);
  });

  test('[PURITY-BUS-U06] a property or key named like a timer is not a global read', () => {
    const source = sourceOf([
      'scheduler.setTimeout(run, 1);',
      'const o = { setInterval: 1 };',
      'clearTimeout(id);',
    ]);
    expect(purityProblems(source)).toStrictEqual([]);
  });

  test('[PURITY-BUS-U07] a computed member call is not a clock call', () => {
    const source = sourceOf(['const a = Date["now"]();', 'const b = Math[random]();']);
    expect(purityProblems(source)).toStrictEqual([]);
  });
  test('[PURITY-BUS-U08] Date() without new reads the clock too', () => {
    const source = sourceOf(['export const now = Date();']);
    expect(purityProblems(source)).toStrictEqual([impure('Date()', 1)]);
  });
});
