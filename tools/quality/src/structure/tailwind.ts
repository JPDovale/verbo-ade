import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { __unstable__loadDesignSystem } from '@tailwindcss/node';
import { at, problem, type Problem } from '../shared/problem.js';
import {
  isNode,
  lineOf,
  nameOf,
  nodes,
  walk,
  type AstNode,
  type SourceFile,
} from '../shared/source.js';
import { TOKENS_FILE } from './design.js';
import { roleSources, type AppProject } from './project.js';

/** Uma classe que uma primitive usa, e onde. */
interface Candidate {
  readonly name: string;
  readonly line: number;
}

interface Collected {
  readonly candidates: Candidate[];
  /** Expressões que montam classes de um jeito que não dá para ler sem rodar (uma chamada). */
  readonly dynamic: number[];
}

/** Os `const` do arquivo, pelo nome: um mapa de variantes, uma string de classes. */
function constants(source: SourceFile): Map<string, AstNode> {
  const found = new Map<string, AstNode>();
  walk(source.program, (node) => {
    const name = node.type === 'VariableDeclarator' ? nameOf(node['id']) : undefined;
    const init = node['init'];
    if (name !== undefined && isNode(init)) found.set(name, init);
  });
  return found;
}

function words(text: string, line: number): Candidate[] {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((name) => ({ name, line }));
}

interface Reader {
  readonly source: SourceFile;
  readonly constants: ReadonlyMap<string, AstNode>;
  readonly seen: Set<string>;
  readonly out: Collected;
}

/** Os nós de onde vêm classes, em cada tipo de expressão (o resto, como um parâmetro, não traz classe). */
function children(node: AstNode): unknown[] {
  const table: Readonly<Record<string, () => unknown[]>> = {
    TemplateLiteral: () => nodes(node['expressions']),
    ConditionalExpression: () => [node['consequent'], node['alternate']],
    LogicalExpression: () => [node['left'], node['right']],
    MemberExpression: () => [node['object']],
    ObjectExpression: () => nodes(node['properties']).map((property) => property['value']),
    ArrayExpression: () => nodes(node['elements']),
    TSAsExpression: () => [node['expression']],
    TSSatisfiesExpression: () => [node['expression']],
    JSXExpressionContainer: () => [node['expression']],
  };
  return table[node.type]?.() ?? [];
}

function quasis(node: AstNode, line: number): Candidate[] {
  return nodes(node['quasis']).flatMap((quasi) => {
    const value: unknown = quasi['value'];
    return typeof value === 'object' && value !== null && 'cooked' in value
      ? words(String(value.cooked), line)
      : [];
  });
}

/** Junta as classes de uma expressão, seguindo os `const` que ela usa. */
function read(reader: Reader, value: unknown): void {
  if (!isNode(value)) return;
  const line = lineOf(reader.source.code, value.start);
  if (value.type === 'Literal' && typeof value['value'] === 'string')
    reader.out.candidates.push(...words(value['value'], line));
  if (value.type === 'TemplateLiteral') reader.out.candidates.push(...quasis(value, line));
  if (value.type === 'CallExpression') reader.out.dynamic.push(line);
  follow(reader, value);
  children(value).forEach((child) => read(reader, child));
}

/** Um identificador que é um `const` do arquivo: as classes vêm do valor dele (uma vez só). */
function follow(reader: Reader, value: AstNode): void {
  const name = value.type === 'Identifier' ? nameOf(value) : undefined;
  const constant = name === undefined ? undefined : reader.constants.get(name);
  if (name === undefined || !constant || reader.seen.has(name)) return;
  reader.seen.add(name);
  read(reader, constant);
}

/** As classes de todo `className` do arquivo. */
function collect(source: SourceFile): Collected {
  const reader: Reader = {
    source,
    constants: constants(source),
    seen: new Set(),
    out: { candidates: [], dynamic: [] },
  };
  walk(source.program, (node) => {
    const name = node['name'];
    if (node.type === 'JSXAttribute' && isNode(name) && name['name'] === 'className')
      read(reader, node['value']);
  });
  return reader.out;
}

const ARBITRARY = /[[\]()]/;
/** O CSS de uma classe que cria cor fora da paleta: degradê, transparência (color-mix) ou cor escrita. */
const OFF_PALETTE =
  /-gradient\(|--tw-gradient-[a-z-]+:|color-mix\(|#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/i;

/**
 * O CSS que a classe aplica: o que vem antes dos `@property` que o Tailwind registra no fim (o
 * `initial-value: #0000` deles não pinta nada; um `ring-1` com a cor da paleta não cria cor).
 */
function applied(css: string | null | undefined): string {
  return String(css).split('@property', 1).toString();
}

/** IMAGO-S016, S017 e S020 sobre uma primitive: nada de valor arbitrário, toda classe existe no tema e nenhuma cria cor. */
function primitiveProblems(
  path: string,
  found: Collected,
  known: (names: readonly string[]) => (string | null)[],
): Problem[] {
  const arbitrary = found.candidates.filter((item) => ARBITRARY.test(item.name));
  const checked = found.candidates.filter((item) => !ARBITRARY.test(item.name));
  const css = known(checked.map((item) => item.name));
  return [
    ...arbitrary.map((item) =>
      problem(
        'IMAGO-S016',
        at(path, item.line),
        `Valor arbitrário na classe ${item.name}.`,
        'Use um token do tema (tokens.css, @theme): cores, espaços e tamanhos vêm de lá, nunca escritos à mão.',
      ),
    ),
    ...checked
      .filter((_, index) => css[index] === null)
      .map((item) =>
        problem(
          'IMAGO-S017',
          at(path, item.line),
          `O Tailwind não gera a classe ${item.name} com os tokens do tema.`,
          'Corrija a classe, ou declare o token que falta em tokens.css (@theme).',
        ),
      ),
    ...checked
      .filter((_, index) => OFF_PALETTE.test(applied(css[index])))
      .map((item) =>
        problem(
          'IMAGO-S020',
          at(path, item.line),
          `A classe ${item.name} cria uma cor fora da paleta (degradê, transparência ou cor fixa).`,
          'Use as cores da paleta como estão: sem degradê, sem /opacidade e sem sombras com cor própria.',
        ),
      ),
    ...found.dynamic.map((line) =>
      problem(
        'IMAGO-S017',
        at(path, line),
        'Classes montadas por uma chamada.',
        'Escreva as classes como texto (ou num mapa const de variantes): o Tailwind e a régua precisam lê-las sem rodar o código.',
      ),
    ),
  ];
}

/** IMAGO-S016, S017 e S020: as classes das primitives, conferidas pelo próprio Tailwind com os tokens do app. */
export async function tailwindProblems(project: AppProject): Promise<Problem[]> {
  const primitives = roleSources(project).filter(({ file }) => file.folder.role === 'primitive');
  const tokens = join(project.root, TOKENS_FILE);
  if (primitives.length === 0 || !existsSync(tokens)) return [];
  const design = await __unstable__loadDesignSystem(readFileSync(tokens, 'utf8'), {
    base: dirname(tokens),
  });
  const known = (names: readonly string[]) => design.candidatesToCss([...names]);
  return primitives.flatMap(({ file, source }) =>
    primitiveProblems(file.path, collect(source), known),
  );
}
