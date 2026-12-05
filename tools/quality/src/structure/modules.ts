import { resolveImport } from '../shared/paths.js';
import { at, problem, type Problem } from '../shared/problem.js';
import { importsOf, lineOf } from '../shared/source.js';
import { valueExports } from './exports.js';
import type { AppProject } from './project.js';

/** Onde moram os módulos do servidor, e o nome da porta de cada um. */
const MODULES = 'src/server/modules/';
const PORT = 'public.port.ts';
const MANIFEST = '.quality/quality.json';

type Graph = Readonly<Record<string, readonly string[]>>;

/** O módulo de um arquivo de `src/server/modules/<módulo>/…` (nenhum fora dali). */
function moduleOf(path: string): string | undefined {
  if (!path.startsWith(MODULES)) return undefined;
  const [name, ...rest] = path.slice(MODULES.length).split('/');
  return rest.length === 0 ? undefined : name;
}

function portOf(module: string): string {
  return `${MODULES}${module}/${PORT}`;
}

/** Um import de um módulo para outro: de onde, para onde e em que linha. */
interface Crossing {
  readonly file: string;
  readonly line: number;
  readonly from: string;
  readonly to: string;
  readonly target: string;
}

function crossings(project: AppProject): Crossing[] {
  const files = new Set(project.byPath.keys());
  return [...project.sources.values()].flatMap((source) => {
    const from = moduleOf(source.path);
    if (from === undefined) return [];
    return importsOf(source).flatMap((use) => {
      const target = resolveImport(source.path, use.specifier, files);
      const to = target === undefined ? undefined : moduleOf(target);
      if (target === undefined || to === undefined || to === from) return [];
      return [{ file: source.path, line: use.line, from, to, target }];
    });
  });
}

/** Os módulos que existem e os declarados batem, e toda aresta vai a um módulo declarado. */
function declarationProblems(project: AppProject, graph: Graph): Problem[] {
  const existing = new Set(
    project.files.flatMap((file) => {
      const module = moduleOf(file.path);
      return module === undefined ? [] : [module];
    }),
  );
  const undeclared = [...existing]
    .filter((module) => !(module in graph))
    .toSorted()
    .map((module) =>
      problem(
        'VERBO-S030',
        `${MODULES}${module}`,
        `O módulo ${module} não está no grafo dos módulos (app.modules).`,
        `Declare-o em app.modules no ${MANIFEST}, com os módulos que ele usa.`,
      ),
    );
  const missing = Object.keys(graph)
    .filter((module) => !existing.has(module))
    .map((module) =>
      problem(
        'VERBO-S030',
        MANIFEST,
        `O módulo ${module} está no grafo, mas não existe em ${MODULES}${module}.`,
        'Tire-o do grafo, ou crie o módulo.',
      ),
    );
  const unknown = Object.entries(graph).flatMap(([module, uses]) =>
    uses
      .filter((used) => !(used in graph) || used === module)
      .map((used) =>
        problem(
          'VERBO-S030',
          MANIFEST,
          `A aresta ${module} → ${used} não vai a outro módulo do grafo.`,
          'Cada módulo usa só outros módulos declarados em app.modules.',
        ),
      ),
  );
  return [...undeclared, ...missing, ...unknown];
}

/** Cada ciclo do grafo declarado, uma vez, como o caminho que volta ao começo. */
function cyclesOf(graph: Graph): string[][] {
  const state = new Map<string, 'open' | 'done'>();
  const found: string[][] = [];
  const visit = (module: string, stack: readonly string[]): void => {
    state.set(module, 'open');
    (graph[module] ?? [])
      .filter((next) => next !== module)
      .forEach((next) => {
        const seen = state.get(next);
        if (seen === 'open') found.push([...stack.slice(stack.indexOf(next)), module, next]);
        if (seen === undefined && next in graph) visit(next, [...stack, module]);
      });
    state.set(module, 'done');
  };
  Object.keys(graph)
    .toSorted()
    .forEach((module) => {
      if (!state.has(module)) visit(module, []);
    });
  return found;
}

function cycleProblems(graph: Graph): Problem[] {
  return cyclesOf(graph).map((cycle) =>
    problem(
      'VERBO-S030',
      MANIFEST,
      `Ciclo no grafo dos módulos: ${cycle.join(' → ')}.`,
      'O grafo dos módulos não tem ciclo: o que os dois usam desce para um módulo que nenhum deles alcança de volta.',
    ),
  );
}

/** Um módulo importa outro só pela porta dele e por uma aresta declarada. */
function importProblems(found: readonly Crossing[], graph: Graph): Problem[] {
  return found.flatMap((crossing) => {
    const { file, line, from, to, target } = crossing;
    if (target !== portOf(to))
      return [
        problem(
          'VERBO-S030',
          at(file, line),
          `O módulo ${from} importa ${target}, de dentro do módulo ${to}.`,
          `Um módulo usa outro só pela porta dele (${portOf(to)}): o que não está nela é do módulo.`,
        ),
      ];
    if ((graph[from] ?? []).includes(to)) return [];
    return [
      problem(
        'VERBO-S030',
        at(file, line),
        `O módulo ${from} usa ${to} sem a aresta no grafo dos módulos.`,
        `Declare ${to} em app.modules.${from} no ${MANIFEST} (sem ciclo), ou tire o uso.`,
      ),
    ];
  });
}

/** Uma aresta declarada que nenhum import usa: o grafo diz só o que existe. */
function unusedProblems(found: readonly Crossing[], graph: Graph): Problem[] {
  const used = new Set(found.map((crossing) => `${crossing.from} ${crossing.to}`));
  return Object.entries(graph).flatMap(([module, uses]) =>
    uses
      .filter((to) => to in graph && to !== module && !used.has(`${module} ${to}`))
      .map((to) =>
        problem(
          'VERBO-S030',
          MANIFEST,
          `A aresta ${module} → ${to} está no grafo, mas ${module} não importa nada de ${to}.`,
          'Tire a aresta do grafo dos módulos.',
        ),
      ),
  );
}

/** A porta só declara tipos: o que o módulo expõe é criado na montagem dele. */
function portProblems(project: AppProject): Problem[] {
  return [...project.sources.values()]
    .filter((source) => {
      const module = moduleOf(source.path);
      return module !== undefined && source.path === portOf(module);
    })
    .flatMap((source) =>
      valueExports(source).map((item) =>
        problem(
          'VERBO-S030',
          at(source.path, lineOf(source.code, item.node.start)),
          `A porta exporta ${item.name}, um valor.`,
          'A porta só declara tipos (recortes dos repositories e services do módulo); a montagem do módulo cria o que ela expõe.',
        ),
      ),
    );
}

/**
 * VERBO-S030: os módulos do servidor e as arestas entre eles estão no grafo `app.modules`, sem ciclo.
 * Um módulo só importa outro pela porta dele (`public.port.ts`, só tipos) e por uma aresta
 * declarada; uma aresta que nenhum import usa sai do grafo.
 */
export function moduleProblems(project: AppProject): Problem[] {
  const graph = project.manifest.app.modules;
  if (graph === undefined) return [];
  const found = crossings(project);
  return [
    ...declarationProblems(project, graph),
    ...cycleProblems(graph),
    ...importProblems(found, graph),
    ...unusedProblems(found, graph),
    ...portProblems(project),
  ];
}
