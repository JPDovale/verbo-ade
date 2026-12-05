import { camel, stemOf } from '../shared/paths.js';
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
import { valueExports } from './exports.js';
import { roleOf, roleSources, type AppProject } from './project.js';

/** Os eventos declarados num contrato: o export e os canais. */
interface DeclaredEvents {
  readonly file: string;
  readonly name: string;
  readonly channels: readonly string[];
}

/** O que a ponte do renderer não usa por fora: o canal do IPC e o próprio IPC. */
const BEHIND_BRIDGE = new Set(['EVENT_CHANNEL', 'ipcRenderer']);

const DECLARE_HINT =
  'Os eventos de um módulo moram no contrato dele: export const <x>Events = defineEvents(<x>, { <evento>: <schema> }), com o nome do arquivo no namespace.';

function lineAt(source: SourceFile, start: number): string {
  return at(source.path, lineOf(source.code, start));
}

/** O nome de uma chave de objeto: identificador ou texto entre aspas. */
function keyName(key: unknown): string {
  const literal = isNode(key) && typeof key['value'] === 'string' ? key['value'] : '';
  return nameOf(key) ?? literal;
}

/** O objeto dos schemas de `defineEvents('<stem>', { … })`, quando a declaração tem essa forma. */
function schemasOf(init: unknown, stem: string): AstNode | undefined {
  const call = isNode(init) && init.type === 'CallExpression' ? init : undefined;
  const [namespace, schemas] = nodes(call?.['arguments']);
  const shaped =
    nameOf(call?.['callee']) === 'defineEvents' &&
    namespace?.['value'] === stem &&
    schemas?.type === 'ObjectExpression';
  return shaped ? schemas : undefined;
}

/** Os eventos de um contrato (nenhum, se ele não declara), ou o problema da declaração. */
function eventsOf(source: SourceFile): DeclaredEvents | Problem | undefined {
  const stem = stemOf(source.path);
  const name = `${camel(stem)}Events`;
  const declared = valueExports(source).find((item) => item.name === name);
  if (!declared) return undefined;
  const schemas = schemasOf(declared.node['init'], stem);
  if (!schemas)
    return problem(
      'VERBO-S029',
      source.path,
      `${name} não é defineEvents('${stem}', { … }).`,
      DECLARE_HINT,
    );
  const channels = nodes(schemas['properties']).map(
    (property) => `${stem}:${keyName(property['key'])}`,
  );
  return { file: source.path, name, channels };
}

/** `defineEvents` fora de um contrato: um evento sem lugar no contrato do módulo. */
function strayDeclarations(project: AppProject): Problem[] {
  return [...project.sources.values()].flatMap((source) => {
    if (roleOf(project.byPath.get(source.path)) === 'contract') return [];
    const found: Problem[] = [];
    walk(source.program, (node) => {
      if (node.type !== 'CallExpression' || nameOf(node['callee']) !== 'defineEvents') return;
      found.push(
        problem(
          'VERBO-S029',
          lineAt(source, node.start),
          'Um evento declarado fora do contrato do módulo.',
          DECLARE_HINT,
        ),
      );
    });
    return found;
  });
}

/** Os eventos que a ponte não expõe: o renderer não os assinaria. */
function unexposed(project: AppProject, events: readonly DeclaredEvents[]): Problem[] {
  const exposed = new Set(
    roleSources(project)
      .filter(({ file }) => file.folder.role === 'bridge')
      .flatMap(({ source }) => {
        const names: string[] = [];
        walk(source.program, (node) => {
          const name = node.type === 'Identifier' ? nameOf(node) : undefined;
          if (name) names.push(name);
        });
        return names;
      }),
  );
  return events
    .filter((declared) => !exposed.has(declared.name))
    .map((declared) =>
      problem(
        'VERBO-S029',
        declared.file,
        `${declared.name} não está exposto na ponte.`,
        'Inclua os eventos no catálogo de src/shared/bridge/verbo.bridge.ts (é por ali que o renderer os assina).',
      ),
    );
}

/** O canal de um evento escrito à mão (fora do contrato), e o renderer passando por fora da ponte. */
function handWritten(project: AppProject, channels: ReadonlySet<string>): Problem[] {
  return [...project.sources.values()].flatMap((source) => {
    const file = project.byPath.get(source.path);
    if (roleOf(file) === 'contract') return [];
    const renderer = file?.zone === 'renderer';
    const found: Problem[] = [];
    walk(source.program, (node) => {
      const value = node.type === 'Literal' ? node['value'] : undefined;
      if (typeof value === 'string' && channels.has(value))
        found.push(
          problem(
            'VERBO-S029',
            lineAt(source, node.start),
            `O canal do evento "${value}" está escrito à mão.`,
            'Use o canal do evento do contrato (<x>Events.<evento>.channel), ou o evento inteiro.',
          ),
        );
      const name = node.type === 'Identifier' ? nameOf(node) : undefined;
      if (renderer && name !== undefined && BEHIND_BRIDGE.has(name))
        found.push(
          problem(
            'VERBO-S029',
            lineAt(source, node.start),
            `O renderer usa ${name}: os eventos chegam só pela ponte.`,
            'Assine com window.verbo.on(<x>Events.<evento>.channel, …), ou pelo store dos recursos.',
          ),
        );
    });
    return found;
  });
}

/**
 * VERBO-S029: todo evento que o servidor (ou o processo principal) empurra tem schema no contrato
 * do módulo (`<x>Events = defineEvents('<x>', …)`, e só ali), está exposto na ponte, e o canal dele
 * nunca é escrito à mão; o renderer assina os eventos só pela ponte (`window.verbo.on`).
 */
export function eventProblems(project: AppProject): Problem[] {
  const read = roleSources(project)
    .filter(({ file }) => file.folder.role === 'contract')
    .flatMap(({ source }) => {
      const events = eventsOf(source);
      return events === undefined ? [] : [events];
    });
  const events = read.filter((item): item is DeclaredEvents => 'channels' in item);
  const channels = new Set(events.flatMap((declared) => declared.channels));
  return [
    ...read.filter((item): item is Problem => 'code' in item),
    ...strayDeclarations(project),
    ...unexposed(project, events),
    ...handWritten(project, channels),
  ];
}
