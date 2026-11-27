import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { at, problem, type Problem } from '../shared/problem.js';
import { lineOf, walk, type AstNode, type SourceFile } from '../shared/source.js';
import { TOKENS_FILE } from './design.js';
import type { AppProject } from './project.js';

/** Um hex da paleta: `#rrggbb`, a única forma de escrever uma cor nos tokens. */
const PALETTE_HEX = /^#[0-9a-f]{6}$/i;
const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi;
const FUNCTION = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix|color)\(/gi;
const DECLARATION = /--color-([a-z0-9-]+|\*)\s*:\s*([^;]+);/gi;
/** O bloco `@theme` (também `@theme inline`, `@theme default`): os tokens e a cor padrão de cada um. */
const THEME = /@theme\b[^{;]*\{/g;
/** Um tema do app: `[data-theme='dracula'] { … }` redefine as cores do `@theme`. */
const VARIANT = /\[data-theme=['"]?([\w-]+)['"]?\]\s*\{/g;

const PALETTE_HINT =
  'Toda cor vem da paleta (tokens.css, @theme): use a classe do token (bg-surface, text-muted…) ou var(--color-…), nunca uma cor escrita à mão.';
const VARIANT_HINT =
  'Todo tema ([data-theme=…]) define exatamente os tokens de cor do @theme: nem um a menos, nem um a mais.';

interface Color {
  readonly name: string;
  readonly value: string;
  readonly index: number;
}

/** Um bloco `{…}` dos tokens: o id (o do tema), onde o corpo começa e o corpo. */
interface Block {
  readonly id: string;
  readonly open: number;
  readonly body: string;
}

/** As cores declaradas num CSS (`--color-x: valor;`), fora o `--color-*: initial`. */
function declared(css: string): Color[] {
  return [...css.matchAll(DECLARATION)]
    .filter((match) => match[1] !== '*')
    .map((match) => ({
      name: String(match[1]),
      value: String(match[2]).trim(),
      index: match.index,
    }));
}

/** Onde fecha o bloco cujo corpo começa em `open` (as chaves de dentro, como um @keyframes, contam). */
function closing(css: string, open: number): number {
  let depth = 1;
  for (const brace of css.slice(open).matchAll(/[{}]/g)) {
    depth += brace[0] === '{' ? 1 : -1;
    if (depth === 0) return open + brace.index;
  }
  return css.length;
}

function blocks(css: string, head: RegExp): Block[] {
  return [...css.matchAll(head)].map((match) => {
    const open = match.index + match[0].length;
    return { id: String(match[1]), open, body: css.slice(open, closing(css, open)) };
  });
}

function hexProblems(css: string, colors: readonly Color[]): Problem[] {
  return colors
    .filter((color) => !PALETTE_HEX.test(color.value))
    .map((color) =>
      problem(
        'VERBO-S020',
        at(TOKENS_FILE, lineOf(css, color.index)),
        `A cor --color-${color.name} não é um hex (${color.value}).`,
        'Escreva cada cor da paleta como #rrggbb: uma forma só, sem transparência nem funções.',
      ),
    );
}

/** Cada tema define os mesmos tokens do `@theme`, e cada tema aparece uma vez. */
function variantProblems(css: string): Problem[] {
  const tokens = new Set(
    blocks(css, THEME).flatMap((theme) => declared(theme.body).map((color) => color.name)),
  );
  return blocks(css, VARIANT).flatMap((variant, position, variants) => {
    const own = declared(variant.body);
    const names = new Set(own.map((color) => color.name));
    const location = at(TOKENS_FILE, lineOf(css, variant.open));
    const repeated = variants.slice(0, position).some((other) => other.id === variant.id);
    return [
      ...(repeated
        ? [
            problem(
              'VERBO-S020',
              location,
              `O tema ${variant.id} aparece mais de uma vez.`,
              VARIANT_HINT,
            ),
          ]
        : []),
      ...[...tokens]
        .filter((name) => !names.has(name))
        .map((name) =>
          problem(
            'VERBO-S020',
            location,
            `O tema ${variant.id} não define --color-${name}.`,
            VARIANT_HINT,
          ),
        ),
      ...own
        .filter((color) => !tokens.has(color.name))
        .map((color) =>
          problem(
            'VERBO-S020',
            at(TOKENS_FILE, lineOf(css, variant.open + color.index)),
            `O tema ${variant.id} define --color-${color.name}, que não existe no @theme.`,
            VARIANT_HINT,
          ),
        ),
    ];
  });
}

/** As cores escritas num texto: um hex fora da paleta, ou qualquer função de cor. */
function literals(text: string, palette: ReadonlySet<string>): { value: string; index: number }[] {
  const hexes = [...text.matchAll(HEX)]
    .filter((match) => !palette.has(match[0].toLowerCase()))
    .map((match) => ({ value: match[0], index: match.index }));
  const functions = [...text.matchAll(FUNCTION)].map((match) => ({
    value: `${match[0]}…)`,
    index: match.index,
  }));
  return [...hexes, ...functions].toSorted((one, other) => one.index - other.index);
}

function strayProblem(path: string, line: number, value: string): Problem {
  return problem('VERBO-S020', at(path, line), `Cor fora da paleta: ${value}.`, PALETTE_HINT);
}

/** Nos tokens, fora das declarações da paleta, nenhuma cor escrita: só var(--color-…). */
function tokenProblems(css: string, palette: ReadonlySet<string>): Problem[] {
  // Cada declaração some, mas deixa as quebras de linha: as linhas do resto continuam as mesmas.
  const blanked = css.replace(DECLARATION, (declaration) =>
    '\n'.repeat(declaration.split('\n').length - 1),
  );
  return literals(blanked, palette).map((item) =>
    strayProblem(TOKENS_FILE, lineOf(blanked, item.index), item.value),
  );
}

/**
 * O texto de uma string, ou de um pedaço de template como está no código (com a crase ou o `${`/`}`
 * das pontas, que não formam nem escondem uma cor); undefined para o resto.
 */
function textOf(node: AstNode, code: string): string | undefined {
  const value = node['value'];
  if (node.type === 'Literal' && typeof value === 'string') return value;
  return node.type === 'TemplateElement' ? code.slice(node.start, node.end) : undefined;
}

/** Nos textos do código (strings e templates), um hex só se for da paleta, e nenhuma função de cor. */
function sourceProblems(source: SourceFile, palette: ReadonlySet<string>): Problem[] {
  const found: Problem[] = [];
  walk(source.program, (node) => {
    const text = textOf(node, source.code);
    if (text === undefined) return;
    const line = lineOf(source.code, node.start);
    literals(text, palette).forEach((item) =>
      found.push(strayProblem(source.path, line, item.value)),
    );
  });
  return found;
}

/**
 * VERBO-S020: a paleta é a única fonte de cor. Cada cor dos tokens é um `#rrggbb`, cada tema define
 * exatamente os tokens do `@theme`, e nenhum outro arquivo escreve uma cor fora da paleta.
 */
export function paletteProblems(project: AppProject): Problem[] {
  const tokens = join(project.root, TOKENS_FILE);
  if (!existsSync(tokens)) return [];
  const css = readFileSync(tokens, 'utf8');
  const colors = declared(css);
  const palette = new Set(colors.map((color) => color.value.toLowerCase()));
  return [
    ...hexProblems(css, colors),
    ...variantProblems(css),
    ...tokenProblems(css, palette),
    ...[...project.sources.values()].flatMap((source) => sourceProblems(source, palette)),
  ];
}
