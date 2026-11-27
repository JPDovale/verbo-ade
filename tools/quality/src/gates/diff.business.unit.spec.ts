import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { checkDiff } from './diff.js';

/** Escrito em partes: a própria política acusaria a linha desta spec. */
const SUPPRESSION = `// ${['ox', 'lint-disable'].join('')}\n`;
const made: string[] = [];

afterEach(() => {
  made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function gitIn(root: string, args: readonly string[]): void {
  execFileSync('git', args, { cwd: root, stdio: 'ignore' });
}

function write(root: string, path: string, content: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
}

/** Um repositório com um commit (o README). */
function repository(): string {
  const root = mkdtempSync(join(tmpdir(), 'verbo-diff-'));
  made.push(root);
  gitIn(root, ['init', '-q']);
  write(root, 'README.md', '# fixture\n');
  gitIn(root, ['add', '.']);
  gitIn(root, [
    '-c',
    'user.name=Verbo ADE',
    '-c',
    'user.email=verbo@example.com',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '-q',
    '-m',
    'init',
  ]);
  return root;
}

const suppression = {
  code: 'diff-fix',
  location: 'src/a.ts:1',
  message: 'Linha nova com supressão de lint.',
  hint: 'Corrija o problema em vez de escondê-lo. Se não tiver como, pare e pergunte a uma pessoa.',
  level: 'FIX',
};
const guarded = {
  code: 'diff-human',
  location: '.quality/quality.json',
  message: 'Mudança num arquivo que define os gates de qualidade.',
  hint: 'Uma pessoa revisa e aprova (VERBO_APPROVED=1 no commit).',
  level: 'HUMAN',
};

describe('checkDiff', () => {
  test('[DIFF-BUS-U01] nothing changed passes with nothing to review', () => {
    expect(checkDiff(repository(), { kind: 'working', base: undefined })).toStrictEqual({
      name: 'diff',
      status: 'pass',
      detail: 'nada a revisar',
      problems: [],
    });
  });

  test('[DIFF-BUS-U02] a FIX finding in the working tree fails the gate', () => {
    const root = repository();
    write(root, 'src/a.ts', SUPPRESSION);
    expect(checkDiff(root, { kind: 'working', base: undefined })).toStrictEqual({
      name: 'diff',
      status: 'fail',
      detail: '1 problema(s)',
      problems: [suppression],
    });
  });

  test('[DIFF-BUS-U03] a HUMAN finding without approval fails the gate', () => {
    const root = repository();
    write(root, '.quality/quality.json', '{}\n');
    expect(checkDiff(root, { kind: 'working', base: undefined })).toStrictEqual({
      name: 'diff',
      status: 'fail',
      detail: '1 problema(s)',
      problems: [guarded],
    });
  });

  test('[DIFF-BUS-U04] approved HUMAN findings pass, counted in the detail', () => {
    const root = repository();
    write(root, '.quality/quality.json', '{}\n');
    write(root, '.quality/hooks/pre-commit', '#!/bin/sh\n');
    expect(checkDiff(root, { kind: 'working', base: undefined }, true)).toStrictEqual({
      name: 'diff',
      status: 'pass',
      detail: '2 achado(s) HUMAN aprovado(s)',
      problems: [],
    });
  });

  test('[DIFF-BUS-U05] approval never lets a FIX finding through', () => {
    const root = repository();
    write(root, 'src/a.ts', SUPPRESSION);
    write(root, '.quality/quality.json', '{}\n');
    expect(checkDiff(root, { kind: 'working', base: undefined }, true)).toStrictEqual({
      name: 'diff',
      status: 'fail',
      detail: '1 problema(s)',
      problems: [suppression],
    });
  });

  test('[DIFF-BUS-U06] in staged mode only what is staged counts', () => {
    const root = repository();
    write(root, 'src/a.ts', SUPPRESSION);
    write(root, '.quality/quality.json', '{}\n');
    gitIn(root, ['add', '.quality/quality.json']);
    expect(checkDiff(root, { kind: 'staged' })).toStrictEqual({
      name: 'diff',
      status: 'fail',
      detail: '1 problema(s)',
      problems: [guarded],
    });
  });

  test('[DIFF-BUS-U07] a base the git does not know breaks the gate', () => {
    expect(() => checkDiff(repository(), { kind: 'working', base: 'nope' })).toThrow(
      'O git não compara com a base "nope".',
    );
  });
});
