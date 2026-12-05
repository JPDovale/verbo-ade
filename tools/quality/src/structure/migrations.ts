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
import { roleOf, type AppProject } from './project.js';

/** As leituras de um schema zod: num arquivo salvo, elas passam pelo `storedFile`. */
const PARSES = new Set(['parse', 'safeParse', 'parseAsync', 'safeParseAsync']);

const REGISTER_HINT =
  'Registre o arquivo no mesmo schema: `export const xStored = storedFile(xSchema, <versão>, { <versão de antes>: (dados) => … })`. A leitura migra pela versão gravada e ignora o campo que não conhece; a escrita segue estrita.';

const READ_HINT =
  'Leia pelo arquivo registrado (`xStored.safeParse` ou `xStored.load`): ele migra da versão gravada até a atual e não invalida o arquivo por um campo de uma versão mais nova.';

/** Um schema com versão: o nome do `const` de cima que a declara, a versão e a linha. */
interface Versioned {
  readonly name: string;
  readonly version: number;
  readonly line: number;
}

/** Um registro: `storedFile(<schema>, <versão>, { <versão de antes>: … })`. */
interface Registration {
  readonly schema: string;
  readonly version: number | undefined;
  /** As versões de origem das migrações (`undefined`: não dá para ler as chaves). */
  readonly from: readonly number[] | undefined;
  readonly line: number;
}

function numberOf(value: unknown): number | undefined {
  return isNode(value) && value.type === 'Literal' && typeof value['value'] === 'number'
    ? value['value']
    : undefined;
}

/** A versão de `version: z.literal(<n>)`; undefined para outra propriedade. */
function versionOf(node: AstNode): number | undefined {
  const value = node['value'];
  if (node.type !== 'Property' || nameOf(node['key']) !== 'version' || !isNode(value))
    return undefined;
  const callee = value['callee'];
  if (value.type !== 'CallExpression' || !isNode(callee) || callee.type !== 'MemberExpression')
    return undefined;
  if (nameOf(callee['object']) !== 'z' || nameOf(callee['property']) !== 'literal')
    return undefined;
  return numberOf(nodes(value['arguments'])[0]);
}

/** O nome do `const` do nível de cima (exportado ou não) que contém o nó. */
function declaredIn(ancestors: readonly AstNode[]): string | undefined {
  const index = ancestors.findIndex(
    (node, position) =>
      node.type === 'VariableDeclarator' &&
      (ancestors[position - 2]?.type === 'Program' || ancestors[position - 3]?.type === 'Program'),
  );
  return index < 0 ? undefined : nameOf(ancestors[index]?.['id']);
}

function versionedIn(source: SourceFile): Versioned[] {
  const found: Versioned[] = [];
  walk(source.program, (node, ancestors) => {
    const version = versionOf(node);
    const name = version === undefined ? undefined : declaredIn(ancestors);
    if (version === undefined || name === undefined) return;
    found.push({ name, version, line: lineOf(source.code, node.start) });
  });
  return found;
}

/** As versões de origem das migrações: as chaves numéricas do objeto. */
function sourcesOf(migrations: unknown): readonly number[] | undefined {
  if (!isNode(migrations) || migrations.type !== 'ObjectExpression') return undefined;
  const keys = nodes(migrations['properties']).map((property) => numberOf(property['key']));
  return keys.every((key) => key !== undefined) ? keys : undefined;
}

function registrationsIn(source: SourceFile): Registration[] {
  const found: Registration[] = [];
  walk(source.program, (node) => {
    if (node.type !== 'CallExpression' || nameOf(node['callee']) !== 'storedFile') return;
    const [schema, version, migrations] = nodes(node['arguments']);
    const name = nameOf(schema);
    if (name === undefined) return;
    found.push({
      schema: name,
      version: numberOf(version),
      from: sourcesOf(migrations),
      line: lineOf(source.code, node.start),
    });
  });
  return found;
}

/**
 * O que falta nas migrações de um registro da versão `version`: cada uma vem de uma versão de antes,
 * e elas formam uma escada sem degrau faltando até a atual (a partir da 2, ao menos a de `version - 1`).
 */
function ladderProblem(registration: Registration, version: number): string | undefined {
  const from = registration.from;
  if (from === undefined)
    return 'as migrações não são um objeto com as versões de origem (números)';
  if (from.some((key) => key >= version))
    return `uma migração vem de uma versão que não é anterior à ${String(version)}`;
  if (version <= 1) return undefined;
  const lowest = Math.min(...from, version - 1);
  const needed = Array.from({ length: version - lowest }, (_, index) => lowest + index);
  const missing = needed.filter((key) => !from.includes(key));
  return missing.length === 0
    ? undefined
    : `falta a migração da versão ${missing.join(', ')} para a seguinte`;
}

function schemaProblems(source: SourceFile): Problem[] {
  const registrations = registrationsIn(source);
  return versionedIn(source).flatMap((versioned) => {
    const registration = registrations.find((item) => item.schema === versioned.name);
    const where = at(source.path, versioned.line);
    if (registration === undefined)
      return [
        problem(
          'VERBO-S025',
          where,
          `${versioned.name} é um arquivo salvo com versão, sem storedFile registrado.`,
          REGISTER_HINT,
        ),
      ];
    if (registration.version !== versioned.version)
      return [
        problem(
          'VERBO-S025',
          at(source.path, registration.line),
          `storedFile(${versioned.name}) registra a versão ${String(registration.version ?? '?')}, mas o schema é da ${String(versioned.version)}.`,
          REGISTER_HINT,
        ),
      ];
    const ladder = ladderProblem(registration, versioned.version);
    return ladder === undefined
      ? []
      : [
          problem(
            'VERBO-S025',
            at(source.path, registration.line),
            `storedFile(${versioned.name}): ${ladder}.`,
            REGISTER_HINT,
          ),
        ];
  });
}

/** As leituras diretas (`xSchema.safeParse(…)`) de um schema registrado, fora dos schemas. */
function directReads(source: SourceFile, stored: ReadonlySet<string>): Problem[] {
  const found: Problem[] = [];
  walk(source.program, (node) => {
    if (node.type !== 'MemberExpression' || node['computed'] === true) return;
    const object = nameOf(node['object']);
    const property = nameOf(node['property']);
    if (object === undefined || !stored.has(object) || property === undefined) return;
    if (!PARSES.has(property)) return;
    found.push(
      problem(
        'VERBO-S025',
        at(source.path, lineOf(source.code, node.start)),
        `${object}.${property} lê um arquivo salvo sem a migração.`,
        READ_HINT,
      ),
    );
  });
  return found;
}

/**
 * VERBO-S025: todo schema de arquivo salvo com versão (`version: z.literal(n)`) tem o `storedFile`
 * dele no mesmo arquivo, com a mesma versão e as migrações das versões de antes (uma escada sem
 * degrau faltando). Fora dos schemas, o arquivo se lê pelo registro (que migra e tolera campo novo),
 * nunca pelo `safeParse` do schema estrito.
 */
export function migrationProblems(project: AppProject): Problem[] {
  const schemas = [...project.sources.values()].filter(
    (source) => roleOf(project.byPath.get(source.path)) === 'schema',
  );
  const stored = new Set(schemas.flatMap((source) => versionedIn(source).map((item) => item.name)));
  return [
    ...schemas.flatMap(schemaProblems),
    ...[...project.sources.values()]
      .filter((source) => roleOf(project.byPath.get(source.path)) !== 'schema')
      .flatMap((source) => directReads(source, stored)),
  ];
}
