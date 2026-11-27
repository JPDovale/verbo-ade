import { builtinModules } from 'node:module';
import { at, problem, type Problem } from '../shared/problem.js';
import { isNodeZone, ROLES, zoneOf, type Zone } from '../shared/roles.js';
import { resolveImport } from '../shared/paths.js';
import {
  importsOf,
  isRelative,
  packageOf,
  type ImportUse,
  type SourceFile,
} from '../shared/source.js';
import { isRoleCode, roleOf, type AppFile, type AppProject } from './project.js';
import { globalReads } from './references.js';

const BUILTINS = new Set(builtinModules);

/** Quem cada processo pode importar por caminho relativo: ele mesmo e o código universal. */
const REACHES: Readonly<Record<Zone, readonly Zone[]>> = {
  shared: ['shared'],
  main: ['main', 'shared'],
  server: ['server', 'shared'],
  preload: ['preload', 'shared'],
  renderer: ['renderer', 'shared'],
};

/** As globais de Node: só adapters (e as entradas) tocam no processo. */
const NODE_GLOBALS = new Set(['process', 'Buffer', '__dirname', '__filename', 'require', 'global']);
/** As globais do navegador: o código universal não supõe DOM. */
const DOM_GLOBALS = new Set(['window', 'document', 'navigator', 'localStorage', 'sessionStorage']);

function isBuiltin(name: string): boolean {
  return name.startsWith('node:') || BUILTINS.has(name);
}

/** VERBO-S003 fora do main e do servidor (fronteira de processo) e VERBO-S005 neles (integração por adapter). */
function packageCode(zone: Zone): string {
  return isNodeZone(zone) ? 'VERBO-S005' : 'VERBO-S003';
}

interface PackageRules {
  /** O que o arquivo pode importar. */
  readonly allowed: ReadonlySet<string>;
  /** As bibliotecas de UI, que só as primitives importam. */
  readonly libraries: ReadonlySet<string>;
}

type RoleFile = AppFile & { readonly folder: NonNullable<AppFile['folder']> };

/** O problema de um pacote que o arquivo não pode importar: biblioteca de UI fora de primitive, ou fronteira. */
function packageProblem(file: RoleFile, zone: Zone, use: ImportUse, rules: PackageRules): Problem {
  if (rules.libraries.has(packageOf(use.specifier)))
    return problem(
      'VERBO-S019',
      at(file.path, use.line),
      `${file.folder.role} importa a biblioteca de UI "${use.specifier}".`,
      'Bibliotecas de UI entram só numa primitive (design-system/primitives): use a primitive que a embrulha, ou crie uma.',
    );
  return problem(
    packageCode(zone),
    at(file.path, use.line),
    `${file.folder.role} (${zone}) não importa "${use.specifier}".`,
    isNodeZone(zone)
      ? `Pacotes e módulos do Node só entram por um adapter: crie (ou use) um provider em ${zone}/shared/providers e injete-o.`
      : `O processo ${zone} só importa ${[...rules.allowed].join(', ') || 'o próprio código'}: o resto chega pela ponte (contratos) ou mora em outro processo.`,
  );
}

function packageProblems(project: AppProject, file: AppFile, source: SourceFile): Problem[] {
  const zone = file.zone;
  if (!zone || file.entry || !isRoleCode(file) || ROLES[file.folder.role].anyPackage) return [];
  const { packages } = project.manifest.app;
  const primitive = file.folder.role === 'primitive';
  const rules: PackageRules = {
    allowed: new Set([...(packages[zone] ?? []), ...(primitive ? packages.primitives : [])]),
    // Numa primitive, as bibliotecas já estão em `allowed`: nunca caem aqui.
    libraries: new Set(packages.primitives),
  };
  return importsOf(source)
    .filter((use) => !isRelative(use.specifier))
    .filter((use) => isBuiltin(use.specifier) || !rules.allowed.has(packageOf(use.specifier)))
    .map((use) => packageProblem(file, zone, use, rules));
}

function crossingProblems(project: AppProject, file: AppFile, source: SourceFile): Problem[] {
  const zone = file.zone;
  if (!zone) return [];
  const files = new Set(project.byPath.keys());
  return importsOf(source).flatMap((use) => {
    const target = resolveImport(file.path, use.specifier, files);
    const targetZone = target ? zoneOf(target.slice('src/'.length)) : undefined;
    if (!targetZone || REACHES[zone].includes(targetZone)) return [];
    return [
      problem(
        'VERBO-S003',
        at(file.path, use.line),
        `O processo ${zone} importa ${target ?? use.specifier}, do processo ${targetZone}.`,
        'Processos só conversam pelo IPC: declare a operação num contrato (src/shared/contracts) e chame-a pela ponte.',
      ),
    ];
  });
}

/** Quem pode ler cada grupo de globais: as entradas, os adapters e (process.env) o config. */
function globalsFor(file: AppFile): ReadonlySet<string> {
  if (file.entry) return new Set();
  const role = roleOf(file);
  const node = role === 'adapter' || role === 'config' ? [] : [...NODE_GLOBALS];
  const dom = file.zone === 'shared' || isNodeZone(file.zone) ? [...DOM_GLOBALS] : [];
  return new Set([...node, ...dom]);
}

function globalProblems(file: AppFile, source: SourceFile): Problem[] {
  if (file.spec || !file.zone) return [];
  return globalReads(source, globalsFor(file)).map((read) =>
    problem(
      NODE_GLOBALS.has(read.name) && isNodeZone(file.zone) ? 'VERBO-S005' : 'VERBO-S003',
      at(file.path, read.line),
      `${roleOf(file) ?? 'Este arquivo'} (${file.zone}) lê a global "${read.name}".`,
      NODE_GLOBALS.has(read.name)
        ? `O processo do Node só é lido num adapter (injetado pela montagem em src/${file.zone === 'server' ? 'server' : 'main'}/index.ts).`
        : 'Código universal, do main e do servidor não supõe navegador.',
    ),
  );
}

/** VERBO-S003 (fronteira entre processos) e a parte de pacotes e globais da VERBO-S005. */
export function boundaryProblems(project: AppProject): Problem[] {
  return project.files.flatMap((file) => {
    const source = project.sources.get(file.path);
    if (!source) return [];
    return [
      ...crossingProblems(project, file, source),
      ...packageProblems(project, file, source),
      ...globalProblems(file, source),
    ];
  });
}
