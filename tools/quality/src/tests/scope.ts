/** Arquivos da raiz do repositório que mudam todo pacote (dependências, manifesto, base do TypeScript). */
const SHARED = new Set([
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'tsconfig.base.json',
  '.quality/quality.json',
]);

/** As configs de um pacote, na raiz dele: mudar uma delas muda todas as specs. */
const PACKAGE_CONFIG = /^(?:vitest[\w.]*\.config\.mts|tsconfig[\w.]*\.json|package\.json)$/;

const CODE = /^src\/.+\.tsx?$/;

/** Os arquivos alterados que são do pacote, relativos a ele (o app é tudo fora de `tools/`). */
function ownPaths(dir: string, changed: readonly string[]): string[] {
  if (dir === '') return changed.filter((path) => !path.startsWith('tools/'));
  const prefix = `${dir}/`;
  return changed.filter((path) => path.startsWith(prefix)).map((path) => path.slice(prefix.length));
}

/**
 * O que rodar das specs de um pacote: todas (`all`), as relacionadas a estes arquivos de código, ou
 * nenhuma (lista vazia: nada do pacote mudou).
 */
export function affectedFiles(dir: string, changed: 'all' | ReadonlySet<string>): 'all' | string[] {
  if (changed === 'all') return 'all';
  const paths = [...changed];
  if (paths.some((path) => SHARED.has(path))) return 'all';
  const own = ownPaths(dir, paths);
  if (own.some((path) => PACKAGE_CONFIG.test(path))) return 'all';
  return own.filter((path) => CODE.test(path)).toSorted();
}
