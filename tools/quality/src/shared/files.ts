import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Pastas que nunca são código do projeto: dependências, saídas de build e a cópia da mutação. */
const SKIPPED = new Set(['node_modules', 'dist', 'out', 'mutation-sandbox', '.git']);

/** Os arquivos dentro de `dir` (relativo à raiz), em profundidade, com caminhos relativos à raiz. */
export function listFiles(root: string, dir: string): string[] {
  const absolute = join(root, dir);
  if (!existsSync(absolute)) return [];
  return readdirSync(absolute, { withFileTypes: true })
    .filter((entry) => !SKIPPED.has(entry.name))
    .flatMap((entry) => {
      const path = `${dir}/${entry.name}`;
      return entry.isDirectory() ? listFiles(root, path) : [path];
    })
    .toSorted();
}

const CODE_FILE = /\.tsx?$/;
const SPEC_FILE = /\.spec\.tsx?$/;

export function isCode(file: string): boolean {
  return CODE_FILE.test(file) && !file.endsWith('.d.ts');
}

export function isSpec(file: string): boolean {
  return SPEC_FILE.test(file);
}
