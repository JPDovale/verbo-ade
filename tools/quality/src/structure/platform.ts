import { at, problem, type Problem } from '../shared/problem.js';
import { isNode, lineOf, nodes, walk, type AstNode, type SourceFile } from '../shared/source.js';
import { memberReads } from './references.js';
import type { AppProject } from './project.js';
import { posix } from 'node:path';

const READS = new Set(['process.platform', 'process.arch']);

/** As funções do `node:os` que dizem em que sistema o código roda. */
const OS_FACTS = new Set(['platform', 'arch', 'type', 'release', 'version', 'machine']);

/** Os nomes de sistema do Node (`process.platform`). */
const SYSTEMS = new Set([
  'linux',
  'darwin',
  'win32',
  'freebsd',
  'openbsd',
  'sunos',
  'aix',
  'cygwin',
  'android',
]);

const HINT =
  'A montagem escolhe o adapter de cada sistema (um adapter por sistema, ou o que ele precisa por opção): o código fora dela não pergunta em que sistema roda.';

function located(source: SourceFile, offset: number, message: string): Problem {
  return problem('VERBO-S022', at(source.path, lineOf(source.code, offset)), message, HINT);
}

/** As funções de sistema importadas do `node:os`. */
function osImports(source: SourceFile): Problem[] {
  return nodes(source.program['body'])
    .filter((node) => node.type === 'ImportDeclaration')
    .filter((node) => {
      const from = node['source'];
      const value = isNode(from) ? from['value'] : undefined;
      return value === 'node:os' || value === 'os';
    })
    .flatMap((node) => nodes(node['specifiers']))
    .filter((specifier) => {
      const imported = specifier['imported'];
      const name = isNode(imported) ? imported['name'] : undefined;
      return specifier.type === 'ImportSpecifier' && typeof name === 'string' && OS_FACTS.has(name);
    })
    .map((specifier) =>
      located(source, specifier.start, 'O sistema é lido do node:os fora da montagem.'),
    );
}

/** As pastas que só um sistema tem (`/proc`, `/sys`): ler delas é depender do Linux. */
const SYSTEM_FOLDERS = ['/proc/', '/sys/'];

/** O texto de um literal ou o começo de um template (`/proc/${pid}/stat` → `/proc/`). */
function textOf(node: AstNode): string | undefined {
  if (node.type === 'Literal' && typeof node['value'] === 'string') return node['value'];
  if (node.type !== 'TemplateElement') return undefined;
  const value: unknown = node['value'];
  const cooked: unknown =
    typeof value === 'object' && value !== null && 'cooked' in value ? value.cooked : undefined;
  return typeof cooked === 'string' ? cooked : undefined;
}

/** O que o texto tem de um sistema: o nome dele (`'win32'`) ou uma pasta só dele (`/proc/…`). */
function systemOf(text: string): string | undefined {
  if (SYSTEMS.has(text)) return `compara o sistema (${text})`;
  const folder = SYSTEM_FOLDERS.find((prefix) => text.startsWith(prefix) || `${text}/` === prefix);
  return folder === undefined ? undefined : `lê ${folder} (só no Linux)`;
}

/** Os nomes de sistema e as pastas de um sistema escritos no código (as do Linux valem num adapter dele). */
function systemNames(source: SourceFile): Problem[] {
  const linux = /\/adapters\/linux-[^/]*$/.test(source.path);
  const found: Problem[] = [];
  walk(source.program, (node) => {
    const text = textOf(node);
    const system = text === undefined ? undefined : systemOf(text);
    if (system === undefined || (linux && system.startsWith('lê '))) return;
    found.push(located(source, node.start, `O código ${system} fora da montagem.`));
  });
  return found;
}

/**
 * VERBO-S022: o sistema operacional só na montagem. `process.platform`, `process.arch`, as funções
 * de sistema do `node:os`, os nomes de sistema (`'win32'`, `'darwin'`, `'linux'`…) e as pastas de
 * um sistema só (`/proc`, `/sys`) ficam nas entradas, que escolhem o adapter de cada sistema; o
 * resto do código não se ramifica por eles.
 */
export function platformProblems(source: SourceFile): Problem[] {
  return [
    ...memberReads(source, READS).map((read) =>
      problem(
        'VERBO-S022',
        at(source.path, read.line),
        `${read.name} lido fora da montagem.`,
        HINT,
      ),
    ),
    ...osImports(source),
    ...systemNames(source),
  ];
}

/** Os sistemas que um app de desktop atende: o adapter de um deles se chama `<sistema>-<nome>.adapter.ts`. */
const TARGETS = ['linux', 'macos', 'windows'] as const;

/**
 * VERBO-S022 (adapters por sistema): o provider que tem um adapter de um sistema (`linux-…`,
 * `macos-…`, `windows-…`) tem um para cada sistema, e a montagem escolhe o da máquina. Sem isso, o
 * que ele faz some sem aviso nos outros sistemas.
 */
export function systemAdapterProblems(project: AppProject): Problem[] {
  const byProvider = new Map<string, Set<string>>();
  project.files
    .filter((file) => file.folder?.role === 'adapter' && !file.spec)
    .forEach((file) => {
      const system = TARGETS.find((target) => posix.basename(file.path).startsWith(`${target}-`));
      if (system === undefined) return;
      const provider = posix.dirname(posix.dirname(file.path));
      byProvider.set(provider, new Set([...(byProvider.get(provider) ?? []), system]));
    });
  return [...byProvider].flatMap(([provider, systems]) => {
    const missing = TARGETS.filter((target) => !systems.has(target));
    if (missing.length === 0) return [];
    return [
      problem(
        'VERBO-S022',
        provider,
        `O provider tem adapter de ${[...systems].join(', ')}, mas não de ${missing.join(', ')}.`,
        'Um adapter por sistema (linux-, macos-, windows-), e a montagem escolhe o da máquina.',
      ),
    ];
  });
}
