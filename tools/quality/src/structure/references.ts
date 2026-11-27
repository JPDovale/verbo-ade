import { isNode, lineOf, nodes, walk, type AstNode, type SourceFile } from '../shared/source.js';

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

/** Os nomes que um padrão de declaração cria (`a`, `{ a, b: c }`, `[a, ...b]`, `a = 1`). */
function bindingNames(pattern: unknown): string[] {
  if (!isNode(pattern)) return [];
  if (pattern.type === 'Identifier' && typeof pattern['name'] === 'string')
    return [pattern['name']];
  if (pattern.type === 'ObjectPattern')
    return nodes(pattern['properties']).flatMap((item) =>
      bindingNames(item.type === 'Property' ? item['value'] : item),
    );
  if (pattern.type === 'ArrayPattern') return nodes(pattern['elements']).flatMap(bindingNames);
  const inner = BINDING_WRAPPERS[pattern.type];
  return inner === undefined ? [] : bindingNames(pattern[inner]);
}

/** Os nós que só embrulham um padrão: o campo onde ele está. */
const BINDING_WRAPPERS: Readonly<Record<string, string>> = {
  AssignmentPattern: 'left',
  RestElement: 'argument',
  TSParameterProperty: 'parameter',
};

const FUNCTIONS = new Set([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
  'TSEmptyBodyFunctionExpression',
  'TSDeclareFunction',
]);

/** Todo nome declarado no arquivo (variáveis, parâmetros, funções, classes): esses não são globais. */
function declaredNames(source: SourceFile): Set<string> {
  const names = new Set<string>();
  walk(source.program, (node) => {
    const found = [
      ...(node.type === 'VariableDeclarator' ? bindingNames(node['id']) : []),
      ...(FUNCTIONS.has(node.type) ? nodes(node['params']).flatMap(bindingNames) : []),
      ...(node.type === 'CatchClause' ? bindingNames(node['param']) : []),
      ...(node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration'
        ? bindingNames(node['id'])
        : []),
    ];
    found.forEach((name) => names.add(name));
  });
  return names;
}

/** As leituras de variáveis globais do arquivo (`process`, `window`…) que estão em `names`. */
export function globalReads(
  source: SourceFile,
  names: ReadonlySet<string>,
  counts: (ancestors: readonly AstNode[]) => boolean = () => true,
): Reference[] {
  const found: Reference[] = [];
  const declared = declaredNames(source);
  walk(source.program, (node, ancestors) => {
    if (node.type !== 'Identifier' || typeof node['name'] !== 'string') return;
    if (
      !names.has(node['name']) ||
      declared.has(node['name']) ||
      isNameOnly(node, ancestors.at(-1)) ||
      !counts(ancestors)
    )
      return;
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

/** Todo `a.b` do arquivo cujo texto está em `paths` (`process.env`, `window.verbo`). */
export function memberReads(source: SourceFile, paths: ReadonlySet<string>): Reference[] {
  const found: Reference[] = [];
  walk(source.program, (node) => {
    const path = memberPath(node);
    if (!path || !paths.has(path.join('.'))) return;
    found.push({ name: path.join('.'), line: lineOf(source.code, node.start) });
  });
  return found;
}
