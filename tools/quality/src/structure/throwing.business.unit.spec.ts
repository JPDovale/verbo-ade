import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { readSource, type SourceFile } from '../shared/source.js';
import { throwingProblems } from './throwing.js';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function sourceOf(path: string, code: string): SourceFile {
  const root = mkdtempSync(join(tmpdir(), 'verbo-throwing-'));
  roots.push(root);
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), code);
  return readSource(root, path);
}

const THROW_HINT =
  'Falha é parte do contrato: devolva `fail({ code, message })` (um `Result`), valide com `safeParse` e, onde uma biblioteca lança, pegue o erro num `try` em volta dela.';

const FLOATING_HINT =
  'Uma promessa disparada sem `await` que rejeita vira uma rejeição solta: use `background(tarefa, falhou)` ou `cycle(...)` do kernel, ou termine a cadeia com `.catch(...)` (ou `.then(ok, falhou)`).';

const FILE = 'src/server/modules/chats/services/send.service.ts';

const ALL = { exceptions: true, floating: true };

function at(line: number, message: string, hint: string) {
  return { code: 'VERBO-S027', location: `${FILE}:${String(line)}`, message, hint };
}

describe('throwingProblems', () => {
  test('[THROWI-BUS-U01] a throw and a throwing parse outside a try are reported at their lines', () => {
    const source = sourceOf(
      FILE,
      [
        'function a(text) {',
        "  if (!text) throw new Error('vazio');",
        '  return schema.parse(JSON.parse(text));',
        '}',
        'const when = Date.parse(text);',
        '',
      ].join('\n'),
    );
    expect(throwingProblems(source, ALL)).toStrictEqual([
      at(2, 'O código lança uma exceção.', THROW_HINT),
      at(3, 'O código chama um .parse() que lança.', THROW_HINT),
      at(3, 'O código chama um .parse() que lança.', THROW_HINT),
    ]);
  });

  test('[THROWI-BUS-U02] inside the block of a try with catch it passes, but not in the catch nor in a callback', () => {
    const source = sourceOf(
      FILE,
      [
        'function a(text) {',
        '  try {',
        '    return JSON.parse(text);',
        '  } catch (error) {',
        '    throw error;',
        '  }',
        '}',
        'function b() {',
        '  try {',
        '    later(() => JSON.parse(text));',
        '  } finally {',
        '    done();',
        '  }',
        '}',
        '',
      ].join('\n'),
    );
    expect(throwingProblems(source, ALL)).toStrictEqual([
      at(5, 'O código lança uma exceção.', THROW_HINT),
      at(10, 'O código chama um .parse() que lança.', THROW_HINT),
    ]);
  });

  test('[THROWI-BUS-U03] a promise fired with void needs a catch, a then with two handlers or a helper', () => {
    const source = sourceOf(
      FILE,
      [
        'void run();',
        'void run().then(next);',
        'void run().catch(report);',
        'void run().then(next, report);',
        'void run().catch(report).finally(close);',
        'background(() => run(), report);',
        'void finished;',
        '',
      ].join('\n'),
    );
    expect(throwingProblems(source, ALL)).toStrictEqual([
      at(1, 'Uma promessa é disparada sem tratar a rejeição.', FLOATING_HINT),
      at(2, 'Uma promessa é disparada sem tratar a rejeição.', FLOATING_HINT),
    ]);
  });

  test('[THROWI-BUS-U04] each part of the rule only runs where its scope says', () => {
    const source = sourceOf(FILE, ["throw new Error('x');", 'void run();', ''].join('\n'));
    expect([
      throwingProblems(source, { exceptions: false, floating: true }),
      throwingProblems(source, { exceptions: true, floating: false }),
      throwingProblems(source, { exceptions: false, floating: false }),
    ]).toStrictEqual([
      [at(2, 'Uma promessa é disparada sem tratar a rejeição.', FLOATING_HINT)],
      [at(1, 'O código lança uma exceção.', THROW_HINT)],
      [],
    ]);
  });
});
