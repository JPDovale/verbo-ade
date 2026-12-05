import { at, problem, type Problem } from '../shared/problem.js';
import { isNode, lineOf, nodes, walk, type AstNode, type SourceFile } from '../shared/source.js';
import { roleOf, type AppProject } from './project.js';

const HINT =
  'O texto que a pessoa lê vem do catálogo do idioma (`catalogs/<idioma>.catalog.ts`), pelo hook de texto do módulo: os dois idiomas ficam lado a lado e nenhuma frase escapa da tradução.';

/** Os papéis que montam a tela com texto dos catálogos. */
const COMPOSING = new Set(['view', 'component']);

/** As props que aparecem na tela (ou para o leitor de tela). */
const VISIBLE = new Set([
  'label',
  'title',
  'placeholder',
  'aria-label',
  'alt',
  'hint',
  'description',
  'tooltip',
  'empty',
]);

const LETTER = /\p{L}/u;

/** O texto do nó, quando ele é escrito à mão: um literal ou um template (só as partes fixas). */
function writtenText(node: unknown): string | undefined {
  if (!isNode(node)) return undefined;
  if (node.type === 'Literal' && typeof node['value'] === 'string') return node['value'];
  if (node.type !== 'TemplateLiteral') return undefined;
  return nodes(node['quasis'])
    .map((quasi) => {
      const value = quasi['value'];
      const cooked =
        typeof value === 'object' && value !== null && 'cooked' in value ? value.cooked : '';
      return typeof cooked === 'string' ? cooked : '';
    })
    .join('');
}

/** O nome de uma prop do JSX (`aria-label`); vazio no `{...spread}` ou com namespace. */
function attributeOf(node: AstNode): string {
  const name = node['name'];
  return isNode(name) && name.type === 'JSXIdentifier' && typeof name['name'] === 'string'
    ? name['name']
    : '';
}

/** O texto solto que o nó põe na tela: um texto do JSX, um `{'…'}` ou uma prop visível. */
function looseText(node: AstNode, parent: AstNode | undefined): string | undefined {
  if (node.type === 'JSXText') return typeof node['value'] === 'string' ? node['value'] : undefined;
  if (node.type === 'JSXExpressionContainer' && parent?.type === 'JSXElement')
    return writtenText(node['expression']);
  if (node.type !== 'JSXAttribute' || !VISIBLE.has(attributeOf(node))) return undefined;
  const value = node['value'];
  return isNode(value) && value.type === 'JSXExpressionContainer'
    ? writtenText(value['expression'])
    : writtenText(value);
}

function sourceProblems(source: SourceFile): Problem[] {
  const found: Problem[] = [];
  walk(source.program, (node, ancestors) => {
    const text = looseText(node, ancestors.at(-1));
    if (text === undefined || !LETTER.test(text)) return;
    found.push(
      problem(
        'VERBO-S033',
        at(source.path, lineOf(source.code, node.start)),
        `O texto "${text.trim()}" está escrito na tela, fora dos catálogos.`,
        HINT,
      ),
    );
  });
  return found;
}

/** VERBO-S033: views e components não escrevem texto visível: ele vem dos catálogos de idioma. */
export function textProblems(project: AppProject): Problem[] {
  return [...project.sources.values()].flatMap((source) => {
    const role = roleOf(project.byPath.get(source.path));
    return role !== undefined && COMPOSING.has(role) ? sourceProblems(source) : [];
  });
}
