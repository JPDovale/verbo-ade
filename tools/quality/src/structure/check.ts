import { posix } from 'node:path';
import { isCode, isSpec, listFiles } from '../shared/files.js';
import type { Manifest } from '../shared/manifest.js';
import { KEBAB, stemOf } from '../shared/paths.js';
import { problem, type Problem } from '../shared/problem.js';
import { readSource } from '../shared/source.js';
import { boundaryProblems } from './boundaries.js';
import { elseIfProblems } from './branches.js';
import { classProblems } from './classes.js';
import { cycleProblems } from './cycles.js';
import { designProblems } from './design.js';
import { environmentProblems } from './environment.js';
import { eventProblems } from './events.js';
import { injectionProblems } from './injection.js';
import { ipcProblems } from './ipc.js';
import { layoutProblems } from './layout.js';
import { migrationProblems } from './migrations.js';
import { moduleProblems } from './modules.js';
import { paletteProblems } from './palette.js';
import { platformProblems, systemAdapterProblems } from './platform.js';
import { loadApp, roleOf, type AppProject } from './project.js';
import { isNodeZone } from '../shared/roles.js';
import { providerProblems } from './providers.js';
import { purityProblems } from './purity.js';
import { roleImportProblems } from './roles.js';
import { shellProblems } from './shells.js';
import { singletonProblems } from './singletons.js';
import { stateProblems } from './state.js';
import { tailwindProblems } from './tailwind.js';
import { textProblems } from './texts.js';
import { aggregateProblems } from './aggregates.js';
import { blockingProblems } from './blocking.js';
import { throwingProblems } from './throwing.js';
import { timerProblems } from './timers.js';
import { vendorProblems } from './vendors.js';
import { windowProblems } from './window.js';
import { writeProblems } from './writes.js';

/** O arquivo de configuração de cada processo de Node: o único que lê process.env. */
const APP_ENVS: Readonly<Record<string, string>> = {
  main: 'src/main/shared/config/env.ts',
  server: 'src/server/shared/config/env.ts',
};
const APP_ENV = APP_ENVS.main ?? 'src/main/shared/config/env.ts';
const TOOL_ENV = 'src/shared/config/env.ts';

/** Onde relógio e aleatoriedade são proibidos: shared, main e servidor, fora dos adapters e entradas. */
function mustBePure(project: AppProject, path: string): boolean {
  const file = project.byPath.get(path);
  if (!file || file.entry || roleOf(file) === 'adapter') return false;
  return file.zone === 'shared' || isNodeZone(file.zone);
}

/** O arquivo de configuração do processo do arquivo (o do main fora do servidor). */
function envOf(project: AppProject, path: string): string {
  const zone = project.byPath.get(path)?.zone;
  return (zone === undefined ? undefined : APP_ENVS[zone]) ?? APP_ENV;
}

/** Fora das entradas (a montagem), no Node e no shared: onde o sistema e o shell não se escolhem. */
function outsideAssembly(project: AppProject, path: string): boolean {
  const file = project.byPath.get(path);
  return file !== undefined && !file.entry && file.zone !== 'renderer';
}

/** Os papéis em que falha é `Result`, nunca exceção (VERBO-S027). */
const RESULT_ROLES = new Set(['adapter', 'service', 'handler', 'repository']);

/** O que a VERBO-S027 cobra no arquivo: só no servidor, as exceções nos papéis e as promessas soltas fora dos mocks. */
function throwingScope(
  project: AppProject,
  path: string,
): { exceptions: boolean; floating: boolean } {
  const file = project.byPath.get(path);
  if (file?.zone !== 'server') return { exceptions: false, floating: false };
  const role = roleOf(file);
  return {
    exceptions: !file.entry && role !== undefined && RESULT_ROLES.has(role),
    floating: role !== 'mock',
  };
}

/** As regras VERBO-S001…S033 sobre o `src` do app. */
async function appProblems(root: string, manifest: Manifest): Promise<Problem[]> {
  const project = loadApp(root, manifest);
  const sources = [...project.sources.values()];
  return [
    ...designProblems(project),
    ...(await tailwindProblems(project)),
    ...paletteProblems(project),
    ...layoutProblems(project),
    ...boundaryProblems(project),
    ...ipcProblems(project),
    ...eventProblems(project),
    ...timerProblems(project),
    ...providerProblems(project),
    ...roleImportProblems(project),
    ...injectionProblems(project),
    ...classProblems(project),
    ...vendorProblems(project),
    ...systemAdapterProblems(project),
    ...writeProblems(project),
    ...migrationProblems(project),
    ...moduleProblems(project),
    ...singletonProblems(project),
    ...sources.flatMap((source) => [
      ...stateProblems(source),
      ...environmentProblems(source, envOf(project, source.path)),
      ...elseIfProblems(source),
      ...(mustBePure(project, source.path) ? purityProblems(source) : []),
      ...(outsideAssembly(project, source.path)
        ? [...platformProblems(source), ...shellProblems(source), ...blockingProblems(source)]
        : []),
      ...throwingProblems(source, throwingScope(project, source.path)),
    ]),
    ...cycleProblems(project.sources, new Set(project.byPath.keys())),
    ...windowProblems(project),
    ...aggregateProblems(project),
    ...textProblems(project),
  ];
}

function toolFolderProblems(
  dir: string,
  folders: Readonly<Record<string, string>>,
  files: readonly string[],
): Problem[] {
  const used = new Set(files.map((file) => posix.dirname(file.slice(`${dir}/src/`.length))));
  const undeclared = files
    .filter((file) => !(posix.dirname(file.slice(`${dir}/src/`.length)) in folders))
    .map((file) =>
      problem(
        'VERBO-S001',
        file,
        'A pasta não está declarada em .quality/quality.json (tools).',
        'Mova o arquivo para uma pasta declarada, ou declare a pasta com uma frase.',
      ),
    );
  const unused = Object.keys(folders)
    .filter((folder) => !used.has(folder))
    .map((folder) =>
      problem(
        'VERBO-S001',
        '.quality/quality.json',
        `A pasta ${dir}/src/${folder} está declarada, mas não existe arquivo nela.`,
        'Remova a declaração, ou crie o arquivo.',
      ),
    );
  const names = files
    .filter((file) => {
      const folder = posix.basename(posix.dirname(file));
      const stem = stemOf(file);
      return (
        !KEBAB.test(stem) ||
        stem.startsWith(`${folder}-`) ||
        stem.endsWith(`-${folder}`) ||
        posix
          .dirname(file)
          .split('/')
          .some((part) => part !== 'src' && !KEBAB.test(part))
      );
    })
    .map((file) =>
      problem(
        'VERBO-S002',
        file,
        'Nome fora de kebab-case, ou repetindo a pasta.',
        'Renomeie em kebab-case, sem repetir o nome da pasta.',
      ),
    );
  return [...undeclared, ...unused, ...names];
}

/** As regras de pasta, nome, estado, ambiente e ciclo (S001, S002, S009, S010, S012) numa ferramenta. */
function toolProblems(
  root: string,
  dir: string,
  folders: Readonly<Record<string, string>>,
): Problem[] {
  const files = listFiles(root, `${dir}/src`);
  const code = files.filter((file) => isCode(file) && !isSpec(file));
  const sources = new Map(
    code.map(
      (file) =>
        [
          file.slice(dir.length + 1),
          readSource(`${root}/${dir}`, file.slice(dir.length + 1)),
        ] as const,
    ),
  );
  const located = (items: readonly Problem[]) =>
    items.map((item) => ({
      ...item,
      location: item.location.startsWith('src/') ? `${dir}/${item.location}` : item.location,
    }));
  return [
    ...toolFolderProblems(dir, folders, files),
    ...located(
      [...sources.values()].flatMap((source) => [
        ...stateProblems(source),
        ...environmentProblems(source, TOOL_ENV),
        ...elseIfProblems(source),
      ]),
    ),
    ...located(cycleProblems(sources, new Set(files.map((file) => file.slice(dir.length + 1))))),
  ];
}

/** Toda a estrutura: o app e cada ferramenta declarada. */
export async function structureProblems(root: string, manifest: Manifest): Promise<Problem[]> {
  return [
    ...(await appProblems(root, manifest)),
    ...Object.entries(manifest.tools).flatMap(([name, tool]) =>
      toolProblems(root, `tools/${name}`, tool.folders),
    ),
  ];
}
