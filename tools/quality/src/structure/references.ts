import { isNode, lineOf, walk, type AstNode, type SourceFile } from '../shared/source.js';

export interface Reference {
  readonly name: string;
  readonly line: number;
}

/** O identificador é um nome (de propriedade, chave, import), não uma leitura de variável. */
function isNameOnly(node: AstNode, parent: AstNode | undefined): boolean {
  if (!parent) return false;
  if (parent.type === 'MemberExpression') return parent['property'] === node && !parent['computed'];
  if (KEYED.has(parent.type)) return parent['key'] === node && !parent['computed'];
  return NAMING.has(parent.type);
}

const KEYED = new Set([
  'Property',
  'PropertyDefinition',
  'MethodDefinition',
  'TSPropertySignature',
  'TSMethodSignature',
  'TSAbstractMethodDefinition',
  'TSAbstractPropertyDefinition',
]);

const NAMING = new Set([
  'ImportSpecifier',
  'ImportDefaultSpecifier',
  'ImportNamespaceSpecifier',
  'ExportSpecifier',
  'TSQualifiedName',
  'LabeledStatement',
]);

/** As leituras de variáveis globais do arquivo (`process`, `window`…) que estão em `names`. */
export function globalReads(source: SourceFile, names: ReadonlySet<string>): Reference[] {
  const found: Reference[] = [];
  walk(source.program, (node, ancestors) => {
    if (node.type !== 'Identifier' || typeof node['name'] !== 'string') return;
    if (!names.has(node['name']) || isNameOnly(node, ancestors.at(-1))) return;
    found.push({ name: node['name'], line: lineOf(source.code, node.start) });
  });
  return found;
}

/** `a.b` com `a` e `b` identificadores: `['a', 'b']`. */
export function memberPath(node: AstNode): readonly [string, string] | undefined {
  if (node.type !== 'MemberExpression' || node['computed']) return undefined;
  const object = node['object'];
  const property = node['property'];
  if (!isNode(object) || !isNode(property)) return undefined;
  const left = object['name'];
  const right = property['name'];
  return typeof left === 'string' && typeof right === 'string' ? [left, right] : undefined;
}

/** Todo `a.b` do arquivo cujo texto está em `paths` (`process.env`, `window.imago`). */
export function memberReads(source: SourceFile, paths: ReadonlySet<string>): Reference[] {
  const found: Reference[] = [];
  walk(source.program, (node) => {
    const path = memberPath(node);
    if (!path || !paths.has(path.join('.'))) return;
    found.push({ name: path.join('.'), line: lineOf(source.code, node.start) });
  });
  return found;
}
