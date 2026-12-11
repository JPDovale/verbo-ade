import { chmodSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { git } from '../shared/git.js';

const HOOKS_DIR = '.quality/hooks';

export type HooksResult = 'installed' | 'not-a-repository' | 'kept-other';

/** Aponta o git para os hooks versionados (commit-msg), respeitando um hooksPath de outro. */
export function installHooks(root: string): { result: HooksResult; current?: string } {
  if (git(root, ['rev-parse', '--git-dir']) === undefined) return { result: 'not-a-repository' };
  const current = git(root, ['config', '--get', 'core.hooksPath'])?.trim();
  if (current && current !== HOOKS_DIR) return { result: 'kept-other', current };
  const dir = join(root, HOOKS_DIR);
  if (existsSync(dir)) readdirSync(dir).forEach((name) => chmodSync(join(dir, name), 0o755));
  git(root, ['config', 'core.hooksPath', HOOKS_DIR]);
  return { result: 'installed' };
}

const TYPES = [
  'feat',
  'fix',
  'docs',
  'style',
  'refactor',
  'perf',
  'test',
  'build',
  'ci',
  'chore',
  'revert',
];
const HEADER = new RegExp(`^(?:${TYPES.join('|')})(?:\\([a-z0-9-]+\\))?!?: \\S.*$`);
const MAX_HEADER = 100;
/** Um caractere fora do ASCII: um acento ou um `ç` denunciam a mensagem em português. */
const NOT_ASCII = /[^\x20-\x7E]/;

/**
 * Conventional Commits em inglês: `tipo(escopo)?: descrição`, primeira linha com até 100 caracteres
 * e só ASCII (o que pega a mensagem em português; o resto do inglês fica com quem escreve).
 */
export function commitMessageProblem(message: string): string | undefined {
  const header =
    message.split('\n').find((line) => line.trim() !== '' && !line.startsWith('#')) ?? '';
  if (header.startsWith('Merge ') || header.startsWith('Revert "')) return undefined;
  if (!HEADER.test(header))
    return `A primeira linha "${header}" não segue Conventional Commits (${TYPES.join(', ')}).`;
  if (NOT_ASCII.test(header))
    return `A primeira linha "${header}" tem caracteres fora do ASCII: as mensagens de commit são em inglês.`;
  return header.length > MAX_HEADER
    ? `A primeira linha tem ${header.length} caracteres (máximo ${MAX_HEADER}).`
    : undefined;
}
