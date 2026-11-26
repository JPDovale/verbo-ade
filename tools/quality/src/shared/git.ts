import { execFileSync } from 'node:child_process';

/** A árvore vazia do git: a base de um repositório ainda sem commits. */
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

export function git(root: string, args: readonly string[]): string | undefined {
  try {
    return execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 1 << 28,
    });
  } catch {
    return undefined;
  }
}

/** HEAD, ou a árvore vazia num repositório sem commits. */
export function headOrEmpty(root: string): string {
  return git(root, ['rev-parse', '--verify', '--quiet', 'HEAD'])?.trim() ? 'HEAD' : EMPTY_TREE;
}

/** Uma faixa de linhas alteradas, inclusiva: `[início, fim]`. */
export type LineRange = readonly [number, number];

/** As linhas alteradas de cada arquivo: todas (arquivo novo) ou as faixas do diff. */
export type ChangedLines = ReadonlyMap<string, 'all' | readonly LineRange[]>;

const HUNK = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/;

/** As faixas adicionadas ou mudadas de cada arquivo num diff com `-U0` (só remoção não conta). */
function hunkRanges(diff: string): Map<string, LineRange[]> {
  const files = new Map<string, LineRange[]>();
  const state = { path: '' };
  diff.split('\n').forEach((line) => {
    if (line.startsWith('+++ ')) state.path = line.startsWith('+++ b/') ? line.slice(6) : '';
    const hunk = HUNK.exec(line);
    const start = Number(hunk?.[1]);
    const count = Number(hunk?.[2] ?? '1');
    if (!hunk || !state.path || count === 0) return;
    files.set(state.path, [...(files.get(state.path) ?? []), [start, start + count - 1]]);
  });
  return files;
}

/** De onde o diff parte: o ponto em que a branch saiu da base, ou HEAD (a árvore vazia sem commits). */
function reference(root: string, base: string | undefined): string {
  if (base === undefined) return headOrEmpty(root);
  const fork = git(root, ['merge-base', base, 'HEAD'])?.trim();
  if (!fork) throw new Error(`Base desconhecida "${base}": o git não compara a branch com ela.`);
  return fork;
}

/**
 * As linhas alteradas (staged, não staged e, com uma base, as da branch desde ela), relativas à raiz
 * do repositório. Um arquivo novo conta inteiro.
 */
export function changedLines(root: string, base?: string): ChangedLines {
  const from = reference(root, base);
  const diff =
    git(root, [
      'diff',
      '-U0',
      '--no-color',
      '--no-ext-diff',
      '--src-prefix=a/',
      '--dst-prefix=b/',
      from,
    ]) ?? '';
  const lines = new Map<string, 'all' | readonly LineRange[]>(hunkRanges(diff));
  const untracked = git(root, ['ls-files', '--others', '--exclude-standard']) ?? '';
  untracked
    .split('\n')
    .filter(Boolean)
    .forEach((path) => lines.set(path, 'all'));
  return lines;
}
