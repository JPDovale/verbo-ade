import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseAst } from 'vite';

/** Um nó ESTree (com os nós do TypeScript) como o parser do Vite entrega: só o que as regras leem. */
export interface AstNode {
  readonly type: string;
  readonly start: number;
  readonly end: number;
  readonly [key: string]: unknown;
}

export interface SourceFile {
  /** Caminho relativo à raiz do pacote. */
  readonly path: string;
  readonly code: string;
  readonly program: AstNode;
}

export interface ImportUse {
  readonly specifier: string;
  readonly line: number;
  /** `import type` (ou todos os nomes com `type`): não existe em runtime. */
  readonly typeOnly: boolean;
}

export function isNode(value: unknown): value is AstNode {
  return typeof value === 'object' && value !== null && typeof (value as AstNode).type === 'string';
}

/** Chama `visit` em todo nó abaixo de `node`, em profundidade, com o caminho de ancestrais. */
export function walk(
  node: unknown,
  visit: (node: AstNode, ancestors: readonly AstNode[]) => void,
  ancestors: readonly AstNode[] = [],
): void {
  if (Array.isArray(node)) {
    node.forEach((child: unknown) => walk(child, visit, ancestors));
    return;
  }
  if (!isNode(node)) return;
  visit(node, ancestors);
  const inner = [...ancestors, node];
  Object.entries(node).forEach(([key, child]) => {
    if (key !== 'type' && typeof child === 'object') walk(child, visit, inner);
  });
}

export function lineOf(code: string, offset: number): number {
  return code.slice(0, offset).split('\n').length;
}

function parseSource(path: string, code: string): SourceFile {
  const program: unknown = parseAst(code, { lang: path.endsWith('.tsx') ? 'tsx' : 'ts' });
  if (!isNode(program)) throw new Error(`${path}: o parser não devolveu um programa.`);
  return { path, code, program };
}

export function readSource(root: string, path: string): SourceFile {
  return parseSource(path, readFileSync(join(root, path), 'utf8'));
}

export function nodes(value: unknown): AstNode[] {
  return Array.isArray(value) ? value.filter(isNode) : [];
}

export function topLevel(source: SourceFile): AstNode[] {
  return nodes(source.program['body']);
}

/** O nome de um `Identifier`; undefined para qualquer outro nó. */
export function nameOf(value: unknown): string | undefined {
  return isNode(value) && value.type === 'Identifier' && typeof value['name'] === 'string'
    ? value['name']
    : undefined;
}

function literal(value: unknown): string | undefined {
  return isNode(value) && typeof value['value'] === 'string' ? value['value'] : undefined;
}

function isTypeOnly(node: AstNode): boolean {
  if (node['importKind'] === 'type' || node['exportKind'] === 'type') return true;
  const specifiers = nodes(node['specifiers']);
  const kind = node.type === 'ImportDeclaration' ? 'importKind' : 'exportKind';
  return specifiers.length > 0 && specifiers.every((specifier) => specifier[kind] === 'type');
}

const MODULE_NODES = new Set([
  'ImportDeclaration',
  'ExportNamedDeclaration',
  'ExportAllDeclaration',
  'ImportExpression',
]);

/** Todo módulo que o arquivo importa ou reexporta (inclusive `import()` com texto fixo). */
export function importsOf(source: SourceFile): ImportUse[] {
  const uses: ImportUse[] = [];
  walk(source.program, (node) => {
    if (!MODULE_NODES.has(node.type)) return;
    const specifier = literal(node['source']);
    if (specifier === undefined) return;
    const typeOnly = isTypeOnly(node);
    uses.push({ specifier, line: lineOf(source.code, node.start), typeOnly });
  });
  return uses;
}

/** O nome do pacote de um import (`@scope/x/y` → `@scope/x`, `node:fs` → `node:fs`). */
export function packageOf(specifier: string): string {
  const parts = specifier.split('/');
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : (parts[0] ?? specifier);
}

export function isRelative(specifier: string): boolean {
  return specifier.startsWith('.');
}
