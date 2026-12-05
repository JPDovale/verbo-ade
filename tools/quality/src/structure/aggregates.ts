import { at, problem, type Problem } from '../shared/problem.js';
import { isNode, lineOf, nameOf, walk, type AstNode, type SourceFile } from '../shared/source.js';
import { roleOf, type AppProject } from './project.js';
import { memberPath } from './references.js';

const HINT =
  'O renderer só mostra: o número pronto (a mediana, a contagem por estado, a soma) vem do servidor, por uma operação do contrato (como metrics.summary ou tests.queue), e um cliente remoto não reimplementa nada. O estado da própria interface (um layout) mora num reducer.';

/** Os papéis do renderer que mostram: aqui nada se agrega (primitives e patterns desenham, reducers decidem). */
const SHOWING = new Set(['view', 'component', 'hook']);

const GROUPING = new Set(['Map.groupBy', 'Object.groupBy']);
const FOLDING = new Set(['reduce', 'reduceRight']);

/** O nome do método chamado (`xs.reduce(…)` → `reduce`), sem a chamada computada. */
function methodOf(call: AstNode): string | undefined {
  const callee = call['callee'];
  if (!isNode(callee) || callee.type !== 'MemberExpression' || callee['computed']) return undefined;
  return nameOf(callee['property']);
}

/** A chamada que agrega: uma dobra (`.reduce()`) ou um agrupamento (`Map.groupBy()`). */
function callOf(node: AstNode): string | undefined {
  const callee = node['callee'];
  const path = isNode(callee) ? memberPath(callee)?.join('.') : undefined;
  if (path !== undefined && GROUPING.has(path)) return `${path}()`;
  const method = methodOf(node);
  return method !== undefined && FOLDING.has(method) ? `.${method}()` : undefined;
}

/** A contagem de um filtro: `xs.filter(…).length`. */
function countOf(node: AstNode): string | undefined {
  if (node['computed'] || nameOf(node['property']) !== 'length') return undefined;
  const object = node['object'];
  const counted =
    isNode(object) && object.type === 'CallExpression' && methodOf(object) === 'filter';
  return counted ? '.filter(…).length' : undefined;
}

/** O que o nó agrega: uma dobra, um agrupamento ou uma contagem. */
function aggregateOf(node: AstNode): string | undefined {
  if (node.type === 'CallExpression') return callOf(node);
  return node.type === 'MemberExpression' ? countOf(node) : undefined;
}

function sourceProblems(source: SourceFile): Problem[] {
  const found: Problem[] = [];
  walk(source.program, (node) => {
    const what = aggregateOf(node);
    if (what === undefined) return;
    found.push(
      problem(
        'VERBO-S032',
        at(source.path, lineOf(source.code, node.start)),
        `${what}: o renderer agrega dados.`,
        HINT,
      ),
    );
  });
  return found;
}

/** VERBO-S032: views, components e hooks não dobram, agrupam nem contam: o agregado vem do servidor. */
export function aggregateProblems(project: AppProject): Problem[] {
  return [...project.sources.values()].flatMap((source) => {
    const role = roleOf(project.byPath.get(source.path));
    return role !== undefined && SHOWING.has(role) ? sourceProblems(source) : [];
  });
}
