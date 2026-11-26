import { builtinModules } from 'node:module';
import { at, problem, type Problem } from '../shared/problem.js';
import { ROLES, zoneOf, type Zone } from '../shared/roles.js';
import { resolveImport } from '../shared/paths.js';
import { importsOf, isRelative, packageOf, type SourceFile } from '../shared/source.js';
import { isRoleCode, roleOf, type AppFile, type AppProject } from './project.js';
import { globalReads } from './references.js';

const BUILTINS = new Set(builtinModules);

/** Quem cada processo pode importar por caminho relativo: ele mesmo e o código universal. */
const REACHES: Readonly<Record<Zone, readonly Zone[]>> = {
  shared: ['shared'],
  main: ['main', 'shared'],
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

/** IMAGO-S003 fora do main (fronteira de processo) e IMAGO-S005 no main (integração por adapter). */
function packageCode(zone: Zone): string {
  return zone === 'main' ? 'IMAGO-S005' : 'IMAGO-S003';
}

function packageProblems(project: AppProject, file: AppFile, source: SourceFile): Problem[] {
  const zone = file.zone;
  if (!zone || file.entry || !isRoleCode(file) || ROLES[file.folder.role].anyPackage) return [];
  const allowed = new Set(project.manifest.app.packages[zone]);
  return importsOf(source)
    .filter((use) => !isRelative(use.specifier))
    .filter((use) => isBuiltin(use.specifier) || !allowed.has(packageOf(use.specifier)))
    .map((use) =>
      problem(
        packageCode(zone),
        at(file.path, use.line),
        `${file.folder.role} (${zone}) não importa "${use.specifier}".`,
        zone === 'main'
          ? 'Pacotes e módulos do Node só entram por um adapter: crie (ou use) um provider em main/shared/providers e injete-o.'
          : `O processo ${zone} só importa ${[...allowed].join(', ') || 'o próprio código'}: o resto chega pela ponte (contratos) ou mora em outro processo.`,
      ),
    );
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
        'IMAGO-S003',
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
  const dom = file.zone === 'shared' || file.zone === 'main' ? [...DOM_GLOBALS] : [];
  return new Set([...node, ...dom]);
}

function globalProblems(file: AppFile, source: SourceFile): Problem[] {
  if (file.spec || !file.zone) return [];
  return globalReads(source, globalsFor(file)).map((read) =>
    problem(
      NODE_GLOBALS.has(read.name) && file.zone === 'main' ? 'IMAGO-S005' : 'IMAGO-S003',
      at(file.path, read.line),
      `${roleOf(file) ?? 'Este arquivo'} (${file.zone}) lê a global "${read.name}".`,
      NODE_GLOBALS.has(read.name)
        ? 'O processo do Node só é lido num adapter (injetado pela montagem em src/main/index.ts).'
        : 'Código universal e do main não supõe navegador.',
    ),
  );
}

/** IMAGO-S003 (fronteira entre processos) e a parte de pacotes e globais da IMAGO-S005. */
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
