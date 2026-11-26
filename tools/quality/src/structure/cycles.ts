import { posix } from 'node:path';
import { resolveImport } from '../shared/paths.js';
import { problem, type Problem } from '../shared/problem.js';
import { importsOf, type SourceFile } from '../shared/source.js';

/** O grafo de imports entre os arquivos do projeto: arquivo → arquivos que ele importa. */
function importGraph(
  sources: ReadonlyMap<string, SourceFile>,
  files: ReadonlySet<string>,
): Map<string, string[]> {
  return new Map(
    [...sources.entries()].map(([path, source]) => [
      path,
      importsOf(source).flatMap((use) => {
        const target = resolveImport(path, use.specifier, files);
        return target === undefined || target === path ? [] : [target];
      }),
    ]),
  );
}

interface Search {
  readonly graph: ReadonlyMap<string, readonly string[]>;
  readonly state: Map<string, 'open' | 'done'>;
  readonly cycles: string[][];
}

function visit(search: Search, node: string, stack: string[]): void {
  search.state.set(node, 'open');
  stack.push(node);
  (search.graph.get(node) ?? []).forEach((next) => {
    const seen = search.state.get(next);
    if (seen === 'open') search.cycles.push([...stack.slice(stack.indexOf(next)), next]);
    if (seen === undefined) visit(search, next, stack);
  });
  stack.pop();
  search.state.set(node, 'done');
}

/** Cada ciclo do grafo, uma vez, como o caminho que volta ao começo. */
function findCycles(graph: ReadonlyMap<string, readonly string[]>): string[][] {
  const search: Search = { graph, state: new Map(), cycles: [] };
  [...graph.keys()].toSorted().forEach((node) => {
    if (!search.state.has(node)) visit(search, node, []);
  });
  return search.cycles;
}

/** O grafo entre pastas: a pasta A depende de B quando um arquivo de A importa um de B. */
function folderGraph(graph: ReadonlyMap<string, readonly string[]>): Map<string, string[]> {
  const folders = new Map<string, Set<string>>();
  graph.forEach((targets, path) => {
    const from = posix.dirname(path);
    const edges = folders.get(from) ?? new Set<string>();
    targets
      .map((target) => posix.dirname(target))
      .filter((to) => to !== from)
      .forEach((to) => edges.add(to));
    folders.set(from, edges);
  });
  return new Map([...folders.entries()].map(([folder, edges]) => [folder, [...edges].toSorted()]));
}

/** IMAGO-S012: sem ciclo de import entre arquivos nem entre pastas. */
export function cycleProblems(
  sources: ReadonlyMap<string, SourceFile>,
  files: ReadonlySet<string>,
): Problem[] {
  const graph = importGraph(sources, files);
  const fileCycles = findCycles(graph).map((cycle) =>
    problem(
      'IMAGO-S012',
      cycle[0] ?? '',
      `Ciclo de imports: ${cycle.join(' → ')}.`,
      'Quebre o ciclo: o que os dois usam desce para um arquivo que nenhum deles importa de volta.',
    ),
  );
  const folderCycles = findCycles(folderGraph(graph)).map((cycle) =>
    problem(
      'IMAGO-S012',
      cycle[0] ?? '',
      `Ciclo entre pastas: ${cycle.join(' → ')}.`,
      'Uma pasta depende da outra, nunca as duas uma da outra: mova o que é comum para uma pasta abaixo das duas.',
    ),
  );
  return [...fileCycles, ...folderCycles];
}
