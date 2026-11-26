import { lineOf, nameOf, nodes, walk, type AstNode, type SourceFile } from '../shared/source.js';
import { memberPath } from '../structure/references.js';

/** Um caso (`test('[ID] …', () => …)`) de uma spec: o título, o ID e quantas asserções ele faz. */
export interface SpecCase {
  readonly title: string;
  readonly id: string | undefined;
  readonly line: number;
  readonly assertions: number;
}

const ID = /^\[([A-Z0-9]+-[A-Z]{3}-[UE]\d{2})\] \S/;

function calleeName(call: AstNode): string | undefined {
  const callee = call['callee'];
  return nameOf(callee);
}

function templateText(node: AstNode | undefined): string | undefined {
  const quasis = node?.type === 'TemplateLiteral' ? nodes(node['quasis']) : [];
  const value: unknown = quasis[0]?.['value'];
  if (quasis.length !== 1 || typeof value !== 'object' || value === null) return undefined;
  return 'cooked' in value ? String(value.cooked) : undefined;
}

function titleOf(call: AstNode): string | undefined {
  const [first] = nodes(call['arguments']);
  if (first?.type === 'Literal' && typeof first['value'] === 'string') return first['value'];
  return templateText(first);
}

/** As chamadas de `expect(…)` dentro de um nó (contando as `expect.…` como uma só). */
function countAssertions(node: unknown): number {
  let count = 0;
  walk(node, (inner) => {
    if (inner.type === 'CallExpression' && calleeName(inner) === 'expect') count += 1;
  });
  return count;
}

/** Os casos da spec, na ordem do arquivo. */
export function casesOf(source: SourceFile): SpecCase[] {
  const found: SpecCase[] = [];
  walk(source.program, (node) => {
    if (node.type !== 'CallExpression' || calleeName(node) !== 'test') return;
    const title = titleOf(node) ?? '';
    const body = nodes(node['arguments'])[1];
    found.push({
      title,
      id: ID.exec(title)?.[1],
      line: lineOf(source.code, node.start),
      assertions: countAssertions(body),
    });
  });
  return found;
}

/** `test.skip`, `describe.only`… : o nome do modificador, se a chamada for uma dessas. */
export function modifierOf(node: AstNode): string | undefined {
  const path = node.type === 'MemberExpression' ? memberPath(node) : undefined;
  if (!path || !['test', 'it', 'describe'].includes(path[0])) return undefined;
  return path[1];
}
