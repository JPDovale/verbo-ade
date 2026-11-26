import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { isCode, isSpec, listFiles } from '../shared/files.js';
import type { Manifest } from '../shared/manifest.js';
import { readSource } from '../shared/source.js';
import { valueExports } from '../structure/exports.js';
import { isRoleCode, loadApp } from '../structure/project.js';
import { ROLES } from '../shared/roles.js';

/** Um pacote com specs: o app (na raiz) ou uma ferramenta (`tools/<nome>`). */
export interface TestPackage {
  readonly name: string;
  /** Relativo à raiz do repositório ('' para o app). */
  readonly dir: string;
  /** Caminho absoluto. */
  readonly root: string;
  /** O config do Vitest, relativo ao pacote; undefined: as specs de `src`. */
  readonly vitestConfig: string | undefined;
  /** O config do Vitest da mutação (sem as specs `e2e`); undefined: o mesmo dos testes. */
  readonly mutationConfig: string | undefined;
}

/** Um arquivo que precisa de spec. */
export interface Target {
  /** Relativo ao pacote (`src/...`). */
  readonly file: string;
  /** Handlers também cobram as categorias validation e contract. */
  readonly handler: boolean;
}

export interface PackageFiles {
  readonly targets: readonly Target[];
  /** As specs do pacote, relativas a ele. */
  readonly specs: readonly string[];
  /** Todos os arquivos de `src`, relativos ao pacote. */
  readonly files: readonly string[];
}

/** O config do Vitest de uma ferramenta, quando ela tem um (senão, as specs de `src`). */
const VITEST_CONFIG = 'vitest.config.mts';
/** O config da mutação: o dos testes sem as specs `e2e` (que rodam programas de verdade). */
const MUTATION_CONFIG = 'vitest.mutation.config.mts';

function configIn(dir: string, name: string): string | undefined {
  return existsSync(join(dir, name)) ? name : undefined;
}

export function testPackages(root: string, manifest: Manifest): TestPackage[] {
  return [
    {
      name: 'app',
      dir: '',
      root,
      vitestConfig: VITEST_CONFIG,
      mutationConfig: configIn(root, MUTATION_CONFIG) ?? VITEST_CONFIG,
    },
    ...Object.keys(manifest.tools).map((name) => {
      const tool = join(root, 'tools', name);
      const config = configIn(tool, VITEST_CONFIG);
      const mutationConfig = configIn(tool, MUTATION_CONFIG) ?? config;
      return { name, dir: `tools/${name}`, root: tool, vitestConfig: config, mutationConfig };
    }),
  ];
}

/** Só tipos (interfaces, aliases) não tem o que testar em runtime. */
function hasRuntime(root: string, file: string): boolean {
  return valueExports(readSource(root, file)).length > 0;
}

function appTargets(pkg: TestPackage, manifest: Manifest): Target[] {
  return loadApp(pkg.root, manifest)
    .files.filter(isRoleCode)
    .filter((file) => ROLES[file.folder.role].target && hasRuntime(pkg.root, file.path))
    .map((file) => ({ file: file.path, handler: file.folder.role === 'handler' }));
}

function toolTargets(pkg: TestPackage, files: readonly string[]): Target[] {
  return files
    .filter((file) => isCode(file) && !isSpec(file) && !file.startsWith('src/entries/'))
    .filter((file) => hasRuntime(pkg.root, file))
    .map((file) => ({ file, handler: false }));
}

export function packageFiles(pkg: TestPackage, manifest: Manifest): PackageFiles {
  const files = listFiles(pkg.root, 'src');
  return {
    targets: pkg.dir === '' ? appTargets(pkg, manifest) : toolTargets(pkg, files),
    specs: files.filter(isSpec),
    files,
  };
}
