import { at, problem, type Problem } from '../shared/problem.js';
import {
  importsOf,
  isNode,
  lineOf,
  nameOf,
  walk,
  type AstNode,
  type SourceFile,
} from '../shared/source.js';
import { roleSources, type AppProject } from './project.js';
import { globalReads, memberPath } from './references.js';

/** O único CSS do app: os tokens do Tailwind (`@theme`) e os estilos de base. */
export const TOKENS_FILE = 'src/renderer/src/design-system/tokens.css';

/** Quem renderiza: o corpo deles roda a cada render, e precisa ser puro (IMAGO-S018). */
const RENDERERS = new Set(['view', 'component', 'pattern', 'primitive']);
/** Quem compõe primitives: não escreve HTML nem estilo (IMAGO-S014). */
const COMPOSERS = new Set(['view', 'component', 'pattern', 'hook']);

const PRIMITIVES_HINT =
  'HTML e estilo só nas primitives (design-system/primitives): use uma primitive (Stack, Text, Image…) ou um pattern, ou crie a primitive que falta.';

function attributeName(node: AstNode): string | undefined {
  const name = node['name'];
  return node.type === 'JSXAttribute' && isNode(name) && typeof name['name'] === 'string'
    ? name['name']
    : undefined;
}

/** O que, num arquivo que compõe, só uma primitive pode ter: um elemento HTML, `className`, `style`. */
function markup(node: AstNode): string | undefined {
  const name = node['name'];
  if (
    node.type === 'JSXOpeningElement' &&
    isNode(name) &&
    name.type === 'JSXIdentifier' &&
    /^[a-z]/.test(String(name['name']))
  )
    return `o elemento <${String(name['name'])}>`;
  const attribute = attributeName(node);
  return attribute === 'className' || attribute === 'style' ? `o atributo ${attribute}` : undefined;
}

function composerProblems(path: string, source: SourceFile): Problem[] {
  const found: Problem[] = [];
  walk(source.program, (node) => {
    const what = markup(node);
    if (what)
      found.push(
        problem(
          'IMAGO-S014',
          at(path, lineOf(source.code, node.start)),
          `${what} fora de uma primitive.`,
          PRIMITIVES_HINT,
        ),
      );
  });
  const sheets = importsOf(source).filter((use) => use.specifier.endsWith('.css'));
  return [
    ...found,
    ...sheets.map((use) =>
      problem(
        'IMAGO-S014',
        at(path, use.line),
        `O CSS ${use.specifier} importado fora da entrada.`,
        `O único CSS é ${TOKENS_FILE}, importado pela entrada do renderer.`,
      ),
    ),
  ];
}

/** Numa primitive, o estilo vem das classes do Tailwind: nada de `style` nem de CSS importado. */
function primitiveProblems(path: string, source: SourceFile): Problem[] {
  const found: Problem[] = [];
  walk(source.program, (node) => {
    if (attributeName(node) === 'style')
      found.push(
        problem(
          'IMAGO-S014',
          at(path, lineOf(source.code, node.start)),
          'O atributo style numa primitive.',
          'Estilo é só className, com as classes do Tailwind (e os tokens do tema).',
        ),
      );
  });
  const sheets = importsOf(source).filter((use) => use.specifier.endsWith('.css'));
  return [
    ...found,
    ...sheets.map((use) =>
      problem(
        'IMAGO-S014',
        at(path, use.line),
        `O CSS ${use.specifier} importado numa primitive.`,
        `Estilo é só className; o que vale para o app inteiro mora em ${TOKENS_FILE}.`,
      ),
    ),
  ];
}

/** IMAGO-S015: nenhum CSS além do `tokens.css`. */
function stylesheetProblems(project: AppProject): Problem[] {
  return project.files
    .filter((file) => file.path.endsWith('.css') && file.path !== TOKENS_FILE)
    .map((file) =>
      problem(
        'IMAGO-S015',
        file.path,
        'Um CSS além do tokens.css.',
        `Cores, fontes e estilos de base vão em ${TOKENS_FILE} (@theme, @layer base); o resto é className numa primitive.`,
      ),
    );
}

const EFFECTS = new Set(['useEffect', 'useLayoutEffect']);
const IMPURE_GLOBALS = new Set([
  'window',
  'document',
  'navigator',
  'localStorage',
  'sessionStorage',
  'fetch',
  'setTimeout',
  'setInterval',
]);
const IMPURE_CALLS = new Set(['Date.now', 'Math.random', 'performance.now', 'crypto.randomUUID']);

/** A função é o callback de um efeito, ou o handler de um evento (`onClick={…}`)? */
function sideEffectAllowed(
  fn: AstNode,
  parent: AstNode | undefined,
  grandparent: AstNode | undefined,
): boolean {
  if (parent?.type === 'CallExpression' && EFFECTS.has(nameOf(parent['callee']) ?? '')) return true;
  const event = grandparent && attributeName(grandparent);
  return (
    fn.type.includes('Function') &&
    parent?.type === 'JSXExpressionContainer' &&
    /^on[A-Z]/.test(event ?? '')
  );
}

/** O nó está dentro de um efeito ou de um handler de evento (onde efeitos são permitidos)? */
function insideSideEffect(ancestors: readonly AstNode[]): boolean {
  return ancestors.some(
    (node, index) =>
      node.type.includes('Function') &&
      sideEffectAllowed(node, ancestors[index - 1], ancestors[index - 2]),
  );
}

/** Uma chamada que lê relógio ou aleatoriedade: `Date.now()`, `Math.random()`, `new Date()`, `Date()`… */
function impureCall(node: AstNode): string | undefined {
  const target = node['callee'];
  const call =
    node.type === 'CallExpression' && isNode(target) ? memberPath(target)?.join('.') : undefined;
  if (call && IMPURE_CALLS.has(call)) return `${call}()`;
  if (nameOf(target) !== 'Date') return undefined;
  if (node.type === 'NewExpression') return 'new Date()';
  return node.type === 'CallExpression' ? 'Date()' : undefined;
}

/** IMAGO-S018: o render não lê relógio, aleatoriedade, rede, storage nem globais do navegador. */
function purityProblems(path: string, source: SourceFile): Problem[] {
  const found: { what: string; line: number }[] = [];
  walk(source.program, (node, ancestors) => {
    const what = insideSideEffect(ancestors) ? undefined : impureCall(node);
    if (what) found.push({ what, line: lineOf(source.code, node.start) });
  });
  globalReads(source, IMPURE_GLOBALS, (ancestors) => !insideSideEffect(ancestors)).forEach((read) =>
    found.push({ what: read.name, line: read.line }),
  );
  return found.map(({ what, line }) =>
    problem(
      'IMAGO-S018',
      at(path, line),
      `${what} no render.`,
      'O render só transforma props e estado: leia isso num efeito (useEffect) ou num handler de evento, ou num hook.',
    ),
  );
}

function markupProblems(role: string, path: string, source: SourceFile): Problem[] {
  if (role === 'primitive') return primitiveProblems(path, source);
  return COMPOSERS.has(role) ? composerProblems(path, source) : [];
}

/** IMAGO-S014, S015 e S018: o design system como o único lugar de HTML e estilo, e o render puro. */
export function designProblems(project: AppProject): Problem[] {
  return [
    ...stylesheetProblems(project),
    ...roleSources(project).flatMap(({ file, source }) => {
      const role = file.folder.role;
      return [
        ...markupProblems(role, file.path, source),
        ...(RENDERERS.has(role) ? purityProblems(file.path, source) : []),
      ];
    }),
  ];
}
