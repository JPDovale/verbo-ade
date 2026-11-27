import { at, problem, type Problem } from '../shared/problem.js';
import { isNode, lineOf, nameOf, walk, type SourceFile } from '../shared/source.js';
import { globalReads, memberPath } from './references.js';

const IMPURE_CALLS = new Set([
  'Date.now',
  'Math.random',
  'performance.now',
  'crypto.randomUUID',
  'crypto.getRandomValues',
]);
const TIMERS = new Set(['setTimeout', 'setInterval', 'setImmediate']);

/** VERBO-S011: relógio, aleatoriedade e timers só por provider (fora dos adapters, nada disso). */
export function purityProblems(source: SourceFile): Problem[] {
  const found: { what: string; line: number }[] = [];
  walk(source.program, (node) => {
    const line = lineOf(source.code, node.start);
    const date = nameOf(node['callee']) === 'Date';
    if (date && node.type === 'NewExpression') found.push({ what: 'new Date()', line });
    if (date && node.type === 'CallExpression') found.push({ what: 'Date()', line });
    const target = node['callee'];
    const callee =
      node.type === 'CallExpression' && isNode(target) ? memberPath(target) : undefined;
    if (callee && IMPURE_CALLS.has(callee.join('.')))
      found.push({ what: `${callee.join('.')}()`, line });
  });
  globalReads(source, TIMERS).forEach((read) => found.push({ what: read.name, line: read.line }));
  return found.map(({ what, line }) =>
    problem(
      'VERBO-S011',
      at(source.path, line),
      `${what}: relógio, aleatoriedade ou timer lido direto.`,
      'Injete um provider (Clock, IdGenerator, Scheduler) para o código ser determinístico nos testes.',
    ),
  );
}
