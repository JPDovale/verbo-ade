import { resolveImport } from '../shared/paths.js';
import { at, problem, type Problem } from '../shared/problem.js';
import { isNode, lineOf, nameOf, nodes, walk, type AstNode } from '../shared/source.js';
import { classMembers, valueExports } from './exports.js';
import { roleOf, type AppProject } from './project.js';

const MODULES = 'src/server/modules/';
const ASSEMBLY = 'src/server/assembly/';

const FUNCTIONS = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);

/** Um repository com estado na memória: o arquivo, a classe e o módulo dele. */
interface Stateful {
  readonly path: string;
  readonly name: string;
  readonly module: string;
}

/** Uma criação (`new`) de um repository com estado na montagem do servidor. */
interface Creation {
  readonly repository: Stateful;
  readonly file: string;
  readonly line: number;
  /** A função que cria (`arquivo#nome`); `null`: no nível do arquivo; `undefined`: uma função sem nome. */
  readonly factory: string | null | undefined;
}

/** O repository guarda estado na memória quando a classe dele tem algum campo (fora do construtor). */
function statefulRepositories(project: AppProject): Map<string, Stateful> {
  return new Map(
    [...project.sources.values()].flatMap((source) => {
      const file = project.byPath.get(source.path);
      const module = source.path.startsWith(MODULES)
        ? source.path.slice(MODULES.length).split('/')[0]
        : undefined;
      if (roleOf(file) !== 'repository' || file?.zone !== 'server' || module === undefined)
        return [];
      const declared = valueExports(source).find((item) => item.kind === 'class');
      if (declared === undefined) return [];
      const fields = classMembers(declared.node).filter(
        (member) => member.type === 'PropertyDefinition' && member['static'] !== true,
      );
      return fields.length === 0
        ? []
        : [[source.path, { path: source.path, name: declared.name, module }] as const];
    }),
  );
}

/** Os nomes importados por um arquivo: nome local → `arquivo#nome exportado`. */
function bindingsOf(
  program: AstNode,
  path: string,
  files: ReadonlySet<string>,
): Map<string, string> {
  const found = new Map<string, string>();
  nodes(program['body'])
    .filter((node) => node.type === 'ImportDeclaration')
    .forEach((node) => {
      const source = node['source'];
      const specifier = isNode(source) ? source['value'] : undefined;
      const target =
        typeof specifier === 'string' ? resolveImport(path, specifier, files) : undefined;
      if (target === undefined) return;
      nodes(node['specifiers']).forEach((item) => {
        const local = nameOf(item['local']);
        const imported = nameOf(item['imported']) ?? 'default';
        if (local !== undefined) found.set(local, `${target}#${imported}`);
      });
    });
  return found;
}

/** A função que envolve o nó: `arquivo#nome`, `null` no nível do arquivo, `undefined` se não tem nome. */
function factoryOf(ancestors: readonly AstNode[], path: string): string | null | undefined {
  const index = ancestors.findLastIndex((node) => FUNCTIONS.has(node.type));
  const fn = ancestors[index];
  if (fn === undefined) return null;
  const parent = ancestors[index - 1];
  const declarator = parent?.type === 'VariableDeclarator' ? nameOf(parent['id']) : undefined;
  const name = fn.type === 'FunctionDeclaration' ? nameOf(fn['id']) : declarator;
  return name === undefined ? undefined : `${path}#${name}`;
}

interface Assembly {
  readonly creations: Creation[];
  /** Quantas vezes cada função (`arquivo#nome`) é chamada na montagem. */
  readonly calls: Map<string, number>;
}

function survey(project: AppProject, stateful: ReadonlyMap<string, Stateful>): Assembly {
  const files = new Set(project.byPath.keys());
  const assembly: Assembly = { creations: [], calls: new Map() };
  project.files
    .filter((file) => file.entry && file.zone === 'server')
    .forEach((file) => {
      const source = project.sources.get(file.path);
      if (source === undefined) return;
      const bindings = bindingsOf(source.program, file.path, files);
      const resolve = (name: string): string => bindings.get(name) ?? `${file.path}#${name}`;
      walk(source.program, (node, ancestors) => {
        const callee = node['callee'];
        const name = isNode(callee) && callee.type === 'Identifier' ? nameOf(callee) : undefined;
        if (name === undefined) return;
        const key = resolve(name);
        if (node.type === 'CallExpression')
          assembly.calls.set(key, (assembly.calls.get(key) ?? 0) + 1);
        const repository = stateful.get(key.slice(0, key.lastIndexOf('#')));
        if (node.type !== 'NewExpression' || repository === undefined) return;
        assembly.creations.push({
          repository,
          file: file.path,
          line: lineOf(source.code, node.start),
          factory: factoryOf(ancestors, file.path),
        });
      });
    });
  return assembly;
}

function creationProblems(
  creation: Creation,
  others: readonly Creation[],
  calls: ReadonlyMap<string, number>,
): Problem[] {
  const { repository, file, line, factory } = creation;
  const where = at(file, line);
  const owner = `${ASSEMBLY}${repository.module}.ts`;
  const twice = others
    .filter((other) => other !== creation)
    .map((other) => at(other.file, other.line));
  const called = factory === null || factory === undefined ? 0 : (calls.get(factory) ?? 0);
  return [
    ...(twice.length === 0
      ? []
      : [
          problem(
            'VERBO-S031',
            where,
            `O ${repository.name} guarda estado na memória e é criado mais de uma vez na montagem (também em ${twice.join(', ')}).`,
            'Crie-o uma vez só, na fábrica do módulo dele, e passe a mesma instância a quem precisa (pelas exportações da fábrica).',
          ),
        ]),
    ...(file === owner
      ? []
      : [
          problem(
            'VERBO-S031',
            where,
            `O ${repository.name} (do módulo ${repository.module}) é criado fora da fábrica do módulo.`,
            `Crie-o em ${owner}; os outros módulos o recebem pelas exportações da fábrica.`,
          ),
        ]),
    ...(factory === undefined
      ? [
          problem(
            'VERBO-S031',
            where,
            `O ${repository.name} é criado numa função sem nome: pode nascer mais de uma vez.`,
            'Crie-o direto na fábrica do módulo, uma vez só.',
          ),
        ]
      : []),
    ...(called > 1
      ? [
          problem(
            'VERBO-S031',
            where,
            `A função ${factory?.split('#')[1] ?? ''}, que cria o ${repository.name}, é chamada ${String(called)} vezes na montagem.`,
            'A fábrica de um repository com estado roda uma vez só: chame-a uma vez e reparta o que ela devolve.',
          ),
        ]
      : []),
  ];
}

/**
 * VERBO-S031: um repository com estado na memória (algum campo na classe: um Map, uma fila, um
 * contador) nasce uma vez só na montagem do servidor, na fábrica do próprio módulo
 * (`src/server/assembly/<módulo>.ts`), numa função chamada uma vez. Duas instâncias são dois estados:
 * o que uma guarda, a outra não vê.
 */
export function singletonProblems(project: AppProject): Problem[] {
  const stateful = statefulRepositories(project);
  if (stateful.size === 0) return [];
  const { creations, calls } = survey(project, stateful);
  return creations.flatMap((creation) =>
    creationProblems(
      creation,
      creations.filter((other) => other.repository === creation.repository),
      calls,
    ),
  );
}
