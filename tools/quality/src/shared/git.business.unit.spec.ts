import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { changedLines, git, headOrEmpty } from './git.js';

const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

let root = '';

/** Roda o git no repositório temporário, sem ler nem mudar a configuração de ninguém. */
function run(...args: string[]): string {
  return execFileSync(
    'git',
    [
      '-c',
      'user.name=Verbo ADE',
      '-c',
      'user.email=verbo@example.com',
      '-c',
      'commit.gpgsign=false',
      '-c',
      'core.hooksPath=/dev/null',
      ...args,
    ],
    { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
  );
}

function write(path: string, content = 'x\n'): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
}

function commitAll(message: string): void {
  run('add', '--all');
  run('commit', '--quiet', '--message', message);
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'verbo-git-')));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('git', () => {
  test('[GIT-BUS-U01] runs git in the given folder and returns its output', () => {
    run('init', '--quiet');
    expect(git(root, ['rev-parse', '--show-toplevel'])).toBe(`${root}\n`);
  });

  test('[GIT-BUS-U02] a failing git command returns nothing', () => {
    expect(git(root, ['rev-parse', '--show-toplevel'])).toBeUndefined();
  });
});

describe('headOrEmpty', () => {
  test('[GIT-BUS-U03] a repository with commits compares against HEAD', () => {
    run('init', '--quiet');
    write('a.ts');
    commitAll('primeiro');
    expect(headOrEmpty(root)).toBe('HEAD');
  });

  test('[GIT-BUS-U04] a repository without commits compares against the empty tree', () => {
    run('init', '--quiet');
    expect(headOrEmpty(root)).toBe(EMPTY_TREE);
  });

  test('[GIT-BUS-U05] a folder outside git compares against the empty tree', () => {
    expect(headOrEmpty(root)).toBe(EMPTY_TREE);
  });
});

describe('changedLines', () => {
  test('[GIT-BUS-U06] changed and added lines count, new files count whole, deletions do not', () => {
    run('init', '--quiet');
    write('kept.ts');
    write('doc.ts', 'a\nb\nc\nd\n');
    write('staged.ts');
    write('shrink.ts', 'a\nb\nc\n');
    write('gone.ts');
    write('removed.ts');
    commitAll('primeiro');
    write('doc.ts', 'a\nB\nc\nd\ne\n');
    write('staged.ts', 'y\nz\n');
    run('add', 'staged.ts');
    write('shrink.ts', 'a\nc\n');
    write('sub/deep/new.ts');
    rmSync(join(root, 'gone.ts'));
    run('rm', '--quiet', 'removed.ts');
    expect(changedLines(root)).toStrictEqual(
      new Map<string, unknown>([
        [
          'doc.ts',
          [
            [2, 2],
            [5, 5],
          ],
        ],
        ['staged.ts', [[1, 2]]],
        ['sub/deep/new.ts', 'all'],
      ]),
    );
  });

  test('[GIT-BUS-U07] a renamed file counts only the lines that changed, under its new name', () => {
    run('init', '--quiet');
    write('old.ts', 'a\nb\nc\nd\ne\nf\n');
    write('same.ts', 'a\nb\nc\nd\ne\nf\n');
    commitAll('primeiro');
    run('mv', 'old.ts', 'new.ts');
    run('mv', 'same.ts', 'moved.ts');
    write('new.ts', 'a\nb\nc\nd\ne\nF\n');
    expect(changedLines(root)).toStrictEqual(new Map([['new.ts', [[6, 6]]]]));
  });

  test('[GIT-BUS-U08] a clean repository has no changed lines', () => {
    run('init', '--quiet');
    write('a.ts');
    commitAll('primeiro');
    expect(changedLines(root)).toStrictEqual(new Map());
  });

  test('[GIT-BUS-U09] with a base, the lines of the branch since it count too', () => {
    run('init', '--quiet', '--initial-branch=main');
    write('base.ts', 'a\nb\n');
    write('dropped.ts');
    commitAll('primeiro');
    run('switch', '--quiet', '--create', 'feature');
    write('branch/added.ts', 'x\ny\nz\n');
    write('base.ts', 'a\nB\n');
    rmSync(join(root, 'dropped.ts'));
    commitAll('segundo');
    run('switch', '--quiet', 'main');
    write('main-only.ts');
    commitAll('na main');
    run('switch', '--quiet', 'feature');
    write('local.ts');
    expect(changedLines(root, 'main')).toStrictEqual(
      new Map<string, unknown>([
        ['base.ts', [[2, 2]]],
        ['branch/added.ts', [[1, 3]]],
        ['local.ts', 'all'],
      ]),
    );
  });

  test('[GIT-BUS-U10] an unknown base is refused', () => {
    run('init', '--quiet');
    write('a.ts');
    commitAll('primeiro');
    expect(() => changedLines(root, 'nope')).toThrow(
      'Base desconhecida "nope": o git não compara a branch com ela.',
    );
  });

  test('[GIT-BUS-U11] a folder outside git has no changed lines', () => {
    expect(changedLines(root)).toStrictEqual(new Map());
  });

  test('[GIT-BUS-U12] a repository without commits counts every new file whole', () => {
    run('init', '--quiet');
    write('a.ts');
    write('b.ts');
    run('add', 'a.ts');
    expect(changedLines(root)).toStrictEqual(
      new Map<string, unknown>([
        ['a.ts', [[1, 1]]],
        ['b.ts', 'all'],
      ]),
    );
  });
});
