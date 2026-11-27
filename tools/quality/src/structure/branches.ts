import { at, problem, type Problem } from '../shared/problem.js';
import { isNode, lineOf, walk, type SourceFile } from '../shared/source.js';

/** VERBO-S012: sem cadeia de `else if` (uma vez por cadeia). */
export function elseIfProblems(source: SourceFile): Problem[] {
  const found: Problem[] = [];
  walk(source.program, (node, ancestors) => {
    if (node.type !== 'IfStatement') return;
    const alternate = node['alternate'];
    if (!isNode(alternate) || alternate.type !== 'IfStatement') return;
    if (ancestors.at(-1)?.['alternate'] === node) return;
    found.push(
      problem(
        'VERBO-S012',
        at(source.path, lineOf(source.code, node.start)),
        'Cadeia de else if.',
        'Use retornos antecipados, um mapa (objeto/Map) ou funções separadas.',
      ),
    );
  });
  return found;
}
