import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { git, headOrEmpty } from '../shared/git.js';

/** O que a política compara: o que está staged (pre-commit) ou a árvore de trabalho contra uma base. */
export type DiffMode =
  { readonly kind: 'staged' } | { readonly kind: 'working'; readonly base: string | undefined };

interface AddedLine {
  readonly line: number;
  readonly text: string;
}

export interface Change {
  readonly path: string;
  readonly added: readonly AddedLine[];
  /** O conteúdo antes (undefined: arquivo novo) e depois (undefined: apagado). */
  readonly before: string | undefined;
  readonly after: string | undefined;
}

const HUNK = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

/** As linhas adicionadas de cada arquivo num diff unificado com `-U0`. */
function parseDiff(diff: string): Map<string, AddedLine[]> {
  const files = new Map<string, AddedLine[]>();
  const state = { path: '', line: 0 };
  diff.split('\n').forEach((text) => {
    if (text.startsWith('+++ ')) {
      state.path = text.startsWith('+++ b/') ? text.slice(6) : '';
      if (state.path) files.set(state.path, files.get(state.path) ?? []);
      return;
    }
    const hunk = HUNK.exec(text);
    if (hunk) {
      state.line = Number(hunk[1]);
      return;
    }
    if (!state.path || !text.startsWith('+')) return;
    files.get(state.path)?.push({ line: state.line, text: text.slice(1) });
    state.line += 1;
  });
  return files;
}

function baseOf(root: string, mode: DiffMode): string {
  return mode.kind === 'working' && mode.base !== undefined ? mode.base : headOrEmpty(root);
}

function untracked(root: string): string[] {
  return (git(root, ['ls-files', '--others', '--exclude-standard']) ?? '')
    .split('\n')
    .filter(Boolean);
}

function contentAt(root: string, ref: string, path: string): string | undefined {
  return git(root, ['show', `${ref}:${path}`]);
}

function current(root: string, mode: DiffMode, path: string): string | undefined {
  if (mode.kind === 'staged') return git(root, ['show', `:${path}`]);
  const file = join(root, path);
  return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
}

/** Cada arquivo alterado, com as linhas adicionadas e o conteúdo de antes e de depois. */
export function changesOf(root: string, mode: DiffMode): Change[] {
  const base = baseOf(root, mode);
  const args =
    mode.kind === 'staged'
      ? [
          'diff',
          '--cached',
          '-U0',
          '--no-color',
          '--no-ext-diff',
          '--src-prefix=a/',
          '--dst-prefix=b/',
          base,
        ]
      : ['diff', '-U0', '--no-color', '--no-ext-diff', '--src-prefix=a/', '--dst-prefix=b/', base];
  const diff = git(root, args);
  if (diff === undefined) throw new Error(`O git não compara com a base "${base}".`);
  const added = parseDiff(diff);
  const fresh = mode.kind === 'working' ? untracked(root) : [];
  fresh.forEach((path) => {
    const text = current(root, mode, path) ?? '';
    added.set(
      path,
      text.split('\n').map((line, index) => ({ line: index + 1, text: line })),
    );
  });
  const names =
    mode.kind === 'staged'
      ? git(root, ['diff', '--cached', '--name-only', base])
      : git(root, ['diff', '--name-only', base]);
  const paths = new Set([...(names ?? '').split('\n').filter(Boolean), ...fresh]);
  return [...paths].toSorted().map((path) => ({
    path,
    added: added.get(path) ?? [],
    before: contentAt(root, base, path),
    after: current(root, mode, path),
  }));
}
