import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { changesOf } from './changes.js';

const GIT = 60_000;
const roots: string[] = [];
const saved: Record<string, string | undefined> = {};

/**
 * Cada repositório é isolado: nenhuma variável GIT_* de fora (num hook, elas apontam para o
 * repositório real), nenhum config do usuário, e um config hostil (cores sempre, diff externo que
 * falha) que o código precisa neutralizar.
 */
const HERMETIC: Readonly<Record<string, string>> = {
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_COUNT: '2',
  GIT_CONFIG_KEY_0: 'color.ui',
  GIT_CONFIG_VALUE_0: 'always',
  GIT_CONFIG_KEY_1: 'diff.external',
  GIT_CONFIG_VALUE_1: 'false',
};

beforeEach(() => {
  Object.assign(saved, process.env);
  Object.keys(process.env)
    .filter((key) => key.startsWith('GIT_'))
    .forEach((key) => Reflect.deleteProperty(process.env, key));
  Object.assign(process.env, HERMETIC);
});

afterEach(() => {
  Object.keys(process.env)
    .filter((key) => key.startsWith('GIT_'))
    .forEach((key) => Reflect.deleteProperty(process.env, key));
  Object.entries(saved)
    .filter(([key]) => key.startsWith('GIT_'))
    .forEach(([key, value]) => Object.assign(process.env, { [key]: value }));
  Object.keys(saved).forEach((key) => Reflect.deleteProperty(saved, key));
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function git(root: string, args: readonly string[]): string {
  return execFileSync(
    'git',
    ['-c', 'user.email=t@t', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', ...args],
    { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], env: process.env },
  );
}

function write(root: string, files: Readonly<Record<string, string>>): void {
  Object.entries(files).forEach(([path, content]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  });
}

/** Um repositório novo (fora do repositório real), opcionalmente com um primeiro commit. */
function repo(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), 'imago-changes-'));
  roots.push(root);
  git(root, ['init', '-q']);
  write(root, files);
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '--allow-empty', '-m', 'inicial']);
  return root;
}

function numbered(first: number, texts: readonly string[]) {
  return texts.map((text, index) => ({ line: first + index, text }));
}

const lines = (count: number, prefix: string) =>
  Array.from({ length: count }, (_, index) => `${prefix}${index + 1}`);

describe('changesOf: staged', () => {
  test(
    '[CHANGE-BUS-U01] a staged new file in a repository without commits is all added lines',
    () => {
      const root = mkdtempSync(join(tmpdir(), 'imago-changes-'));
      roots.push(root);
      git(root, ['init', '-q']);
      write(root, { 'src/a.ts': 'um\ndois\n', 'loose.ts': 'solto\n' });
      git(root, ['add', 'src/a.ts']);
      expect(changesOf(root, { kind: 'staged' })).toStrictEqual([
        {
          path: 'src/a.ts',
          added: numbered(1, ['um', 'dois']),
          before: undefined,
          after: 'um\ndois\n',
        },
      ]);
    },
    GIT,
  );

  test(
    '[CHANGE-BUS-U02] a staged edit carries the added lines and the staged content, not the working one',
    () => {
      const original = lines(30, 'linha ');
      const root = repo({ 'a.ts': `${original.join('\n')}\n` });
      const edited = [
        ...original.slice(0, 11),
        ...lines(12, 'nova '),
        ...original.slice(23, 27),
        'fim',
        ...original.slice(28),
      ];
      write(root, { 'a.ts': `${edited.join('\n')}\n` });
      git(root, ['add', 'a.ts']);
      write(root, { 'a.ts': 'depois do add\n' });
      expect(changesOf(root, { kind: 'staged' })).toStrictEqual([
        {
          path: 'a.ts',
          added: [...numbered(12, lines(12, 'nova ')), ...numbered(28, ['fim'])],
          before: `${original.join('\n')}\n`,
          after: `${edited.join('\n')}\n`,
        },
      ]);
    },
    GIT,
  );

  test(
    '[CHANGE-BUS-U03] a staged deletion has no added lines and no content after',
    () => {
      const root = repo({ 'gone.ts': 'antes\n', 'kept.ts': 'fica\n' });
      git(root, ['rm', '-q', 'gone.ts']);
      expect(changesOf(root, { kind: 'staged' })).toStrictEqual([
        { path: 'gone.ts', added: [], before: 'antes\n', after: undefined },
      ]);
    },
    GIT,
  );

  test(
    '[CHANGE-BUS-U04] nothing staged means no changes, even with unstaged and untracked files',
    () => {
      const root = repo({ 'a.ts': 'a\n' });
      write(root, { 'a.ts': 'b\n', 'new.ts': 'novo\n' });
      expect(changesOf(root, { kind: 'staged' })).toStrictEqual([]);
    },
    GIT,
  );
});

describe('changesOf: working tree', () => {
  test(
    '[CHANGE-BUS-U05] against HEAD: edits, deletions and untracked files, sorted by path',
    () => {
      const root = repo({
        'z.ts': 'um\ndois\ntres\n',
        'gone.ts': 'antes\n',
        '.gitignore': 'ignored.ts\n',
      });
      write(root, {
        'z.ts': 'um\n@@ -1 +7 @@\ntres\n',
        'a.ts': 'novo\nfim',
        'ignored.ts': 'ignorado\n',
      });
      rmSync(join(root, 'gone.ts'));
      expect(changesOf(root, { kind: 'working', base: undefined })).toStrictEqual([
        {
          path: 'a.ts',
          added: numbered(1, ['novo', 'fim']),
          before: undefined,
          after: 'novo\nfim',
        },
        { path: 'gone.ts', added: [], before: 'antes\n', after: undefined },
        {
          path: 'z.ts',
          added: numbered(2, ['@@ -1 +7 @@']),
          before: 'um\ndois\ntres\n',
          after: 'um\n@@ -1 +7 @@\ntres\n',
        },
      ]);
    },
    GIT,
  );

  test(
    '[CHANGE-BUS-U06] an untracked file counts every line, the empty last one included',
    () => {
      const root = repo({ 'a.ts': 'a\n' });
      write(root, { 'dir/new.ts': 'x\ny\n' });
      expect(changesOf(root, { kind: 'working', base: undefined })).toStrictEqual([
        {
          path: 'dir/new.ts',
          added: numbered(1, ['x', 'y', '']),
          before: undefined,
          after: 'x\ny\n',
        },
      ]);
    },
    GIT,
  );

  test(
    '[CHANGE-BUS-U07] against a base: everything since it, committed or not',
    () => {
      const root = repo({ 'a.ts': 'a\n' });
      const base = git(root, ['rev-parse', 'HEAD']).trim();
      write(root, { 'b.ts': 'b\n' });
      git(root, ['add', 'b.ts']);
      git(root, ['commit', '-q', '-m', 'segundo']);
      write(root, { 'a.ts': 'a\nmais\n' });
      expect(changesOf(root, { kind: 'working', base })).toStrictEqual([
        { path: 'a.ts', added: numbered(2, ['mais']), before: 'a\n', after: 'a\nmais\n' },
        { path: 'b.ts', added: numbered(1, ['b']), before: undefined, after: 'b\n' },
      ]);
      expect(changesOf(root, { kind: 'working', base: undefined })).toStrictEqual([
        { path: 'a.ts', added: numbered(2, ['mais']), before: 'a\n', after: 'a\nmais\n' },
      ]);
    },
    GIT,
  );

  test(
    '[CHANGE-BUS-U08] a clean working tree has no changes',
    () => {
      const root = repo({ 'a.ts': 'a\n' });
      expect(changesOf(root, { kind: 'working', base: undefined })).toStrictEqual([]);
    },
    GIT,
  );

  test(
    '[CHANGE-BUS-U09] single-line hunks and several hunks in one file are numbered right',
    () => {
      const original = lines(40, 'l');
      const root = repo({ 'a.ts': `${original.join('\n')}\n` });
      const edited = original.with(4, 'l5 editada').with(19, 'l20 editada').with(34, 'l35 editada');
      write(root, { 'a.ts': `${edited.join('\n')}\n` });
      expect(changesOf(root, { kind: 'working', base: undefined })).toStrictEqual([
        {
          path: 'a.ts',
          added: [
            { line: 5, text: 'l5 editada' },
            { line: 20, text: 'l20 editada' },
            { line: 35, text: 'l35 editada' },
          ],
          before: `${original.join('\n')}\n`,
          after: `${edited.join('\n')}\n`,
        },
      ]);
    },
    GIT,
  );

  test(
    '[CHANGE-BUS-U10] a base git cannot compare with is an error',
    () => {
      const root = repo({ 'a.ts': 'a\n' });
      expect(() => changesOf(root, { kind: 'working', base: 'nope' })).toThrow(
        new Error('O git não compara com a base "nope".'),
      );
    },
    GIT,
  );
});
