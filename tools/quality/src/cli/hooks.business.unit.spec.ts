import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { commitMessageProblem, installHooks } from './hooks.js';

const TYPES = 'feat, fix, docs, style, refactor, perf, test, build, ci, chore, revert';
const made: string[] = [];

afterEach(() => {
  made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-hooks-'));
  made.push(dir);
  return dir;
}

function gitIn(root: string, args: readonly string[]): string {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: 'pipe' });
}

function repository(): string {
  const root = tempDir();
  gitIn(root, ['init', '-q']);
  return root;
}

function hooksPath(root: string): string {
  return gitIn(root, ['config', '--get', 'core.hooksPath']);
}

describe('installHooks', () => {
  test('[HOOKS-BUS-U01] outside a git repository nothing is installed', () => {
    expect(installHooks(tempDir())).toStrictEqual({ result: 'not-a-repository' });
  });

  test('[HOOKS-BUS-U02] points core.hooksPath to .quality/hooks, even without the folder', () => {
    const root = repository();
    expect(installHooks(root)).toStrictEqual({ result: 'installed' });
    expect(hooksPath(root)).toBe('.quality/hooks\n');
  });

  test('[HOOKS-BUS-U03] makes every versioned hook executable', () => {
    const root = repository();
    mkdirSync(join(root, '.quality/hooks'), { recursive: true });
    writeFileSync(join(root, '.quality/hooks/pre-commit'), '#!/bin/sh\n', { mode: 0o644 });
    writeFileSync(join(root, '.quality/hooks/commit-msg'), '#!/bin/sh\n', { mode: 0o600 });
    expect(installHooks(root)).toStrictEqual({ result: 'installed' });
    expect(statSync(join(root, '.quality/hooks/pre-commit')).mode & 0o777).toBe(0o755);
    expect(statSync(join(root, '.quality/hooks/commit-msg')).mode & 0o777).toBe(0o755);
  });

  test('[HOOKS-BUS-U04] keeps the hooksPath of another tool and says which', () => {
    const root = repository();
    gitIn(root, ['config', 'core.hooksPath', '.husky']);
    expect(installHooks(root)).toStrictEqual({ result: 'kept-other', current: '.husky' });
    expect(hooksPath(root)).toBe('.husky\n');
  });

  test('[HOOKS-BUS-U05] installing again over its own hooksPath is fine', () => {
    const root = repository();
    gitIn(root, ['config', 'core.hooksPath', '.quality/hooks']);
    expect(installHooks(root)).toStrictEqual({ result: 'installed' });
    expect(hooksPath(root)).toBe('.quality/hooks\n');
  });

  test('[HOOKS-BUS-U06] an empty hooksPath counts as unset', () => {
    const root = repository();
    gitIn(root, ['config', 'core.hooksPath', '']);
    expect(installHooks(root)).toStrictEqual({ result: 'installed' });
    expect(hooksPath(root)).toBe('.quality/hooks\n');
  });
});

describe('commitMessageProblem', () => {
  test('[HOOKS-BUS-U07] accepts a type with a description', () => {
    expect(commitMessageProblem('feat: open a session')).toBeUndefined();
  });

  test('[HOOKS-BUS-U08] accepts a scope and the breaking mark', () => {
    expect(
      commitMessageProblem('fix(agents-2)!: fix the session\n\ncorpo é livre'),
    ).toBeUndefined();
  });

  test('[HOOKS-BUS-U09] skips blank, whitespace and comment lines before the header', () => {
    expect(commitMessageProblem('\n   \n# Escreva a mensagem\nchore: x')).toBeUndefined();
  });

  test('[HOOKS-BUS-U10] lets merge and revert commits through', () => {
    expect(commitMessageProblem('Merge branch main into x')).toBeUndefined();
    expect(commitMessageProblem('Revert "feat: x"')).toBeUndefined();
  });

  test('[HOOKS-BUS-U11] a header that only contains Merge is still checked', () => {
    expect(commitMessageProblem('Fix Merge ')).toBe(
      `A primeira linha "Fix Merge " não segue Conventional Commits (${TYPES}).`,
    );
  });

  test('[HOOKS-BUS-U12] refuses an unknown or capitalized type, naming the accepted ones', () => {
    expect(commitMessageProblem('Feat: x')).toBe(
      `A primeira linha "Feat: x" não segue Conventional Commits (${TYPES}).`,
    );
    expect(commitMessageProblem('wip: x')).toBe(
      `A primeira linha "wip: x" não segue Conventional Commits (${TYPES}).`,
    );
  });

  test('[HOOKS-BUS-U13] refuses a missing space, description or a bad scope', () => {
    expect(commitMessageProblem('feat:x')).toBe(
      `A primeira linha "feat:x" não segue Conventional Commits (${TYPES}).`,
    );
    expect(commitMessageProblem('feat: ')).toBe(
      `A primeira linha "feat: " não segue Conventional Commits (${TYPES}).`,
    );
    expect(commitMessageProblem('feat(Core): x')).toBe(
      `A primeira linha "feat(Core): x" não segue Conventional Commits (${TYPES}).`,
    );
  });

  test('[HOOKS-BUS-U14] the header must be the whole first line', () => {
    expect(commitMessageProblem('x feat: y')).toBe(
      `A primeira linha "x feat: y" não segue Conventional Commits (${TYPES}).`,
    );
  });

  test('[HOOKS-BUS-U15] an empty message has an empty header', () => {
    expect(commitMessageProblem('# só comentário\n\n')).toBe(
      `A primeira linha "" não segue Conventional Commits (${TYPES}).`,
    );
  });

  test('[HOOKS-BUS-U16] only the first line is the header', () => {
    expect(commitMessageProblem('sem tipo\nfeat: x')).toBe(
      `A primeira linha "sem tipo" não segue Conventional Commits (${TYPES}).`,
    );
  });

  test('[HOOKS-BUS-U17] the header may have up to 100 characters', () => {
    expect(commitMessageProblem(`feat: ${'a'.repeat(94)}`)).toBeUndefined();
    expect(commitMessageProblem(`feat: ${'a'.repeat(95)}`)).toBe(
      'A primeira linha tem 101 caracteres (máximo 100).',
    );
  });

  test('[HOOKS-BUS-U18] every conventional type is accepted', () => {
    const refused = TYPES.split(', ').filter((type) => commitMessageProblem(`${type}: x`));
    expect(refused).toStrictEqual([]);
  });

  test('[HOOKS-BUS-U19] a header in Portuguese (an accent, a cedilla) is refused: commits are in English', () => {
    expect(commitMessageProblem('feat: abre uma sessão')).toBe(
      'A primeira linha "feat: abre uma sessão" tem caracteres fora do ASCII: as mensagens de commit são em inglês.',
    );
    expect(commitMessageProblem('fix(chats): começa recolhida')).toBe(
      'A primeira linha "fix(chats): começa recolhida" tem caracteres fora do ASCII: as mensagens de commit são em inglês.',
    );
  });
});
