import { posix } from 'node:path';

const EXTENSIONS = ['', '.ts', '.tsx', '/index.ts', '/index.tsx'];

/**
 * O arquivo do projeto que um import relativo alcança (`./x` → `src/a/x.ts`); undefined quando não
 * é relativo ou não existe. Aceita o `.js` dos imports em ESM (`./x.js` → `./x.ts`).
 */
export function resolveImport(
  from: string,
  specifier: string,
  files: ReadonlySet<string>,
): string | undefined {
  if (!specifier.startsWith('.')) return undefined;
  const base = posix.join(posix.dirname(from), specifier);
  const stems = base.endsWith('.js') ? [base, base.slice(0, -3)] : [base];
  return stems
    .flatMap((stem) => EXTENSIONS.map((extension) => `${stem}${extension}`))
    .find((candidate) => files.has(candidate));
}

/** `a/b/c.ts` → `c`; `use-x.hook.ts` → `use-x`. */
export function stemOf(file: string): string {
  const name = posix.basename(file);
  return name.slice(0, name.indexOf('.') === -1 ? name.length : name.indexOf('.'));
}

/** `kebab-case` → `KebabCase`. */
export function pascal(kebab: string): string {
  return kebab
    .split('-')
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join('');
}

/** `kebab-case` → `kebabCase`. */
export function camel(kebab: string): string {
  const name = pascal(kebab);
  return `${name.charAt(0).toLowerCase()}${name.slice(1)}`;
}

export const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
