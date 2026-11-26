import {
  isNode,
  lineOf,
  nameOf,
  nodes,
  topLevel,
  type AstNode,
  type SourceFile,
} from '../shared/source.js';

export interface Exported {
  readonly name: string;
  /** `type`: interface ou alias, não existe em runtime. */
  readonly kind: 'class' | 'function' | 'value' | 'type';
  readonly node: AstNode;
  readonly line: number;
}

const TYPE_DECLARATIONS = new Set(['TSInterfaceDeclaration', 'TSTypeAliasDeclaration']);

function declared(source: SourceFile, declaration: AstNode): Exported[] {
  const line = lineOf(source.code, declaration.start);
  if (declaration.type === 'VariableDeclaration')
    return nodes(declaration['declarations']).map((item) => ({
      name: nameOf(item['id']) ?? '',
      kind: 'value',
      node: item,
      line,
    }));
  const name = nameOf(declaration['id']) ?? '';
  if (TYPE_DECLARATIONS.has(declaration.type))
    return [{ name, kind: 'type', node: declaration, line }];
  if (declaration.type === 'ClassDeclaration')
    return [{ name, kind: 'class', node: declaration, line }];
  if (declaration.type === 'FunctionDeclaration')
    return [{ name, kind: 'function', node: declaration, line }];
  return [{ name, kind: 'value', node: declaration, line }];
}

function listed(source: SourceFile, node: AstNode): Exported[] {
  const line = lineOf(source.code, node.start);
  return nodes(node['specifiers']).map((specifier) => ({
    name: nameOf(specifier['exported']) ?? '',
    kind: node['exportKind'] === 'type' || specifier['exportKind'] === 'type' ? 'type' : 'value',
    node: specifier,
    line,
  }));
}

/** Tudo que o arquivo exporta, com o tipo de cada coisa (`export default` vira o nome `default`). */
function exportsOf(source: SourceFile): Exported[] {
  return topLevel(source).flatMap((node): Exported[] => {
    const line = lineOf(source.code, node.start);
    if (node.type === 'ExportDefaultDeclaration')
      return [{ name: 'default', kind: 'value', node, line }];
    if (node.type === 'ExportAllDeclaration') return [{ name: '*', kind: 'value', node, line }];
    if (node.type !== 'ExportNamedDeclaration') return [];
    const declaration = node['declaration'];
    return isNode(declaration) ? declared(source, declaration) : listed(source, node);
  });
}

export function valueExports(source: SourceFile): Exported[] {
  return exportsOf(source).filter((item) => item.kind !== 'type');
}

/** Os membros do corpo de uma classe. */
export function classMembers(node: AstNode): AstNode[] {
  const body = node['body'];
  return isNode(body) ? nodes(body['body']) : [];
}

/** O nome da classe-mãe (`extends X`); undefined sem `extends` ou com expressão. */
export function superName(node: AstNode): string | undefined {
  return nameOf(node['superClass']);
}

/** O construtor da classe, se houver. */
function constructorOf(node: AstNode): AstNode | undefined {
  return classMembers(node).find(
    (member) => member.type === 'MethodDefinition' && member['kind'] === 'constructor',
  );
}

/** Os parâmetros do construtor: nome e o tipo anotado (só o nome do tipo referenciado). */
export function constructorParams(
  node: AstNode,
): { name: string; type: string | undefined; start: number }[] {
  const constructor = constructorOf(node);
  const value = constructor?.['value'];
  if (!isNode(value)) return [];
  return nodes(value['params']).map((param) => {
    const inner =
      param.type === 'TSParameterProperty' && isNode(param['parameter'])
        ? param['parameter']
        : param;
    return { name: nameOf(inner) ?? '', type: annotatedType(inner), start: inner.start };
  });
}

/** `x: Foo` → `Foo`; `x: Foo<Bar>` → `Foo`; undefined sem anotação ou com tipo que não é referência. */
function annotatedType(node: AstNode): string | undefined {
  const annotation = node['typeAnnotation'];
  const type = isNode(annotation) ? annotation['typeAnnotation'] : undefined;
  return isNode(type) && type.type === 'TSTypeReference' ? nameOf(type['typeName']) : undefined;
}
