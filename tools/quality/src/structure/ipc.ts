import { camel, resolveImport, stemOf } from '../shared/paths.js';
import { at, problem, type Problem } from '../shared/problem.js';
import {
  isNode,
  lineOf,
  nameOf,
  nodes,
  topLevel,
  walk,
  type AstNode,
  type SourceFile,
} from '../shared/source.js';
import { classMembers, valueExports } from './exports.js';
import { roleSources, type AppProject } from './project.js';
import { memberPath } from './references.js';

/** Um contrato declarado: o export, o namespace e as operações. */
interface DeclaredContract {
  readonly file: string;
  readonly name: string;
  readonly operations: readonly string[];
}

/** O `defineContract(…)` exportado com o nome do contrato; os outros exports só podem ser os eventos. */
function contractCall(source: SourceFile, name: string): AstNode | undefined {
  const exported = valueExports(source);
  const events = name.replace(/Contract$/, 'Events');
  const contract = exported.find((item) => item.name === name);
  const init = contract?.node['init'];
  const others = exported.filter((item) => item.name !== name && item.name !== events);
  return others.length === 0 &&
    isNode(init) &&
    init.type === 'CallExpression' &&
    nameOf(init['callee']) === 'defineContract'
    ? init
    : undefined;
}

/** O nome de uma chave de objeto: identificador ou texto entre aspas. */
function keyName(key: unknown): string {
  const literal = isNode(key) && typeof key['value'] === 'string' ? key['value'] : '';
  return nameOf(key) ?? literal;
}

function contractOf(source: SourceFile): DeclaredContract | Problem {
  const name = `${camel(stemOf(source.path))}Contract`;
  const call = contractCall(source, name);
  const [namespace, schemas] = nodes(call?.['arguments']);
  if (!call || namespace?.['value'] !== stemOf(source.path) || schemas?.type !== 'ObjectExpression')
    return problem(
      'VERBO-S004',
      source.path,
      `O contrato exporta só const ${name} = defineContract('${stemOf(source.path)}', { … }) (e os eventos dele).`,
      'O namespace é o nome do arquivo: o canal de cada operação sai daí, nunca escrito à mão.',
    );
  const operations = nodes(schemas['properties']).map((property) => keyName(property['key']));
  return { file: source.path, name, operations };
}

/** O nome exportado e o arquivo de onde vem um nome local importado (`{ x as y }` → `x`). */
function importOf(
  project: AppProject,
  source: SourceFile,
  local: string,
): { name: string; file: string } | undefined {
  const found = topLevel(source)
    .filter((node) => node.type === 'ImportDeclaration')
    .flatMap((node) =>
      nodes(node['specifiers'])
        .filter((specifier) => nameOf(specifier['local']) === local)
        .map((specifier) => ({ from: node['source'], name: nameOf(specifier['imported']) })),
    )[0];
  const from = found?.from;
  const file =
    isNode(from) && typeof from['value'] === 'string'
      ? resolveImport(source.path, from['value'], new Set(project.byPath.keys()))
      : undefined;
  return file && found?.name ? { name: found.name, file } : undefined;
}

/** O `readonly contract = xContract.operação` de um handler, resolvido para o contrato importado. */
function servedOperation(
  project: AppProject,
  source: SourceFile,
): { contract: string; operation: string; file: string } | undefined {
  const declared = valueExports(source).find((item) => item.kind === 'class');
  const property =
    declared &&
    classMembers(declared.node).find(
      (member) => member.type === 'PropertyDefinition' && nameOf(member['key']) === 'contract',
    );
  const value = property?.['value'];
  const path = isNode(value) ? memberPath(value) : undefined;
  const imported = path ? importOf(project, source, path[0]) : undefined;
  return path && imported
    ? { contract: imported.name, operation: path[1], file: imported.file }
    : undefined;
}

function handlerProblems(project: AppProject, contracts: readonly DeclaredContract[]): Problem[] {
  const served = new Map<string, string[]>();
  const problems = roleSources(project)
    .filter(({ file }) => file.folder.role === 'handler')
    .flatMap(({ file, source }) => {
      const operation = servedOperation(project, source);
      const contract =
        operation &&
        contracts.find((item) => item.file === operation.file && item.name === operation.contract);
      if (operation && contract?.operations.includes(operation.operation)) {
        const key = `${contract.file}#${operation.operation}`;
        served.set(key, [...(served.get(key) ?? []), file.path]);
        return [];
      }
      return [
        problem(
          'VERBO-S004',
          file.path,
          'O handler não declara a operação que atende.',
          'Declare readonly contract = <x>Contract.<operação>, importando o contrato de src/shared/contracts.',
        ),
      ];
    });
  return [...problems, ...coverage(contracts, served)];
}

function coverage(
  contracts: readonly DeclaredContract[],
  served: ReadonlyMap<string, readonly string[]>,
): Problem[] {
  return contracts.flatMap((contract) =>
    contract.operations.flatMap((operation) => {
      const handlers = served.get(`${contract.file}#${operation}`) ?? [];
      if (handlers.length === 1) return [];
      return [
        problem(
          'VERBO-S004',
          contract.file,
          handlers.length === 0
            ? `A operação ${operation} não tem handler.`
            : `A operação ${operation} tem ${handlers.length} handlers: ${handlers.join(', ')}.`,
          'Toda operação de contrato tem exatamente um handler em src/<main|server>/modules/<módulo>/handlers.',
        ),
      ];
    }),
  );
}

function bridgeProblems(project: AppProject, contracts: readonly DeclaredContract[]): Problem[] {
  const bridges = roleSources(project).filter(({ file }) => file.folder.role === 'bridge');
  const exposed = new Set(
    bridges.flatMap(({ source }) => {
      const names: string[] = [];
      walk(source.program, (node) => {
        const name = node.type === 'Identifier' ? nameOf(node) : undefined;
        if (name) names.push(name);
      });
      return names;
    }),
  );
  return contracts
    .filter((contract) => !exposed.has(contract.name))
    .map((contract) =>
      problem(
        'VERBO-S004',
        contract.file,
        `${contract.name} não está exposto na ponte.`,
        'Inclua o contrato em src/shared/bridge/verbo.bridge.ts (é por ali que o renderer o enxerga).',
      ),
    );
}

function channelLiterals(project: AppProject, channels: ReadonlySet<string>): Problem[] {
  return [...project.sources.values()].flatMap((source) => {
    if (project.byPath.get(source.path)?.folder?.role === 'contract') return [];
    const found: Problem[] = [];
    walk(source.program, (node) => {
      if (
        node.type !== 'Literal' ||
        typeof node['value'] !== 'string' ||
        !channels.has(node['value'])
      )
        return;
      found.push(
        problem(
          'VERBO-S004',
          at(source.path, lineOf(source.code, node.start)),
          `O canal "${node['value']}" está escrito à mão.`,
          'Use o canal da operação do contrato (<x>Contract.<operação>.channel), ou a ponte.',
        ),
      );
    });
    return found;
  });
}

/** VERBO-S004: IPC só por contrato: canal derivado, um handler por operação e tudo exposto na ponte. */
export function ipcProblems(project: AppProject): Problem[] {
  const declared = roleSources(project)
    .filter(({ file }) => file.folder.role === 'contract')
    .map(({ source }) => contractOf(source));
  const contracts = declared.filter((item): item is DeclaredContract => 'operations' in item);
  const channels = new Set(
    contracts.flatMap((contract) =>
      contract.operations.map((operation) => `${stemOf(contract.file)}:${operation}`),
    ),
  );
  return [
    ...declared.filter((item): item is Problem => 'code' in item),
    ...handlerProblems(project, contracts),
    ...bridgeProblems(project, contracts),
    ...channelLiterals(project, channels),
  ];
}
