import { posix } from 'node:path';
import { resolveImport } from '../shared/paths.js';
import { at, problem, type Problem } from '../shared/problem.js';
import {
  importsOf,
  lineOf,
  nameOf,
  walk,
  type AstNode,
  type SourceFile,
} from '../shared/source.js';
import { memberPath } from '../structure/references.js';
import { casesOf, modifierOf } from './cases.js';
import { CATEGORIES, type Category, type Definition, type Definitions } from './definitions.js';
import type { Target } from './packages.js';

const CATEGORY_CODES: Readonly<Record<Category, string>> = {
  business: 'BUS',
  validation: 'VAL',
  contract: 'CTR',
  browser: 'BRW',
};
const LEVEL_CODES = { unit: 'U', e2e: 'E' } as const;

const SPEC = /^(.+)\.(business|validation|contract|browser)\.(unit|e2e)\.spec\.tsx?$/;

/** A spec de uma categoria de um alvo, sem a extensão (`.ts` ou `.tsx`). */
function specBase(target: string, category: Category, level: Definition['level']): string {
  return `${target.replace(/\.tsx?$/, '')}.${category}.${level}.spec`;
}

function hasSpec(specs: ReadonlySet<string>, base: string): boolean {
  return specs.has(`${base}.ts`) || specs.has(`${base}.tsx`);
}

/** VERBO-T002: toda categoria ligada de um alvo tem a sua spec, ao lado dele. */
export function missingSpecs(
  prefix: string,
  targets: readonly Target[],
  definitions: Definitions,
  specs: readonly string[],
): Problem[] {
  const present = new Set(specs);
  return targets.flatMap((target) => {
    const definition = definitions.targets[target.file];
    if (!definition) return [];
    return CATEGORIES.filter((category) => definition.categories[category])
      .filter((category) => !hasSpec(present, specBase(target.file, category, definition.level)))
      .map((category) => {
        const base = specBase(target.file, category, definition.level);
        return problem(
          'VERBO-T002',
          `${prefix}${base}.ts`,
          `Falta a spec ${category} de ${target.file}.`,
          `Crie-a com os casos [${definition.code}-${CATEGORY_CODES[category]}-${LEVEL_CODES[definition.level]}01]…`,
        );
      });
  });
}

export interface NamedSpec {
  readonly file: string;
  readonly target: string;
  readonly category: Category;
  readonly definition: Definition;
}

function targetOf(
  file: string,
  targets: readonly Target[],
): { target: Target; category: Category; level: string } | undefined {
  const match = SPEC.exec(file);
  const target = targets.find((item) => item.file.replace(/\.tsx?$/, '') === match?.[1]);
  const category = CATEGORIES.find((item) => item === match?.[2]);
  return target && category && match?.[3] ? { target, category, level: match[3] } : undefined;
}

/** VERBO-T003: a spec tem o nome de um alvo, de uma categoria ligada e do nível da definição. */
export function nameSpec(
  prefix: string,
  file: string,
  targets: readonly Target[],
  definitions: Definitions,
): NamedSpec | Problem {
  const found = targetOf(file, targets);
  const definition = found ? definitions.targets[found.target.file] : undefined;
  if (!found || !definition)
    return problem(
      'VERBO-T003',
      `${prefix}${file}`,
      'A spec não é de nenhum alvo de teste.',
      'Specs se chamam <alvo>.<business|validation|contract|browser>.<unit|e2e>.spec.ts, ao lado do alvo.',
    );
  if (!definition.categories[found.category] || found.level !== definition.level)
    return problem(
      'VERBO-T003',
      `${prefix}${file}`,
      `A categoria ${found.category} (${found.level}) não está ligada para ${found.target.file}.`,
      'Ligue-a em .quality/tests/definitions.json, ou apague a spec.',
    );
  return { file, target: found.target.file, category: found.category, definition };
}

const BANNED_MATCHERS = new Set([
  'toBeTruthy',
  'toBeFalsy',
  'toBeDefined',
  'toEqual',
  'toMatchObject',
  'toContain',
  'toContainEqual',
  'toHaveProperty',
  'toMatch',
  'toMatchSnapshot',
  'toMatchInlineSnapshot',
  'toThrowErrorMatchingSnapshot',
  'toThrowErrorMatchingInlineSnapshot',
  'toMatchFileSnapshot',
  'toHaveBeenCalled',
]);
const BANNED_EXPECT = new Set([
  'anything',
  'any',
  'objectContaining',
  'arrayContaining',
  'stringContaining',
  'stringMatching',
]);
const BANNED_VI = new Set([
  'mock',
  'doMock',
  'hoisted',
  'spyOn',
  'stubGlobal',
  'stubEnv',
  'unmock',
]);
const REAL_TIME = new Set(['Date.now', 'Math.random', 'performance.now']);
const BRANCHES = new Set([
  'IfStatement',
  'ForStatement',
  'ForInStatement',
  'ForOfStatement',
  'WhileStatement',
  'DoWhileStatement',
  'SwitchStatement',
  'ConditionalExpression',
  'TryStatement',
]);
const CASTS = new Set(['TSAsExpression', 'TSTypeAssertion', 'TSNonNullExpression']);

interface Rule {
  readonly code: string;
  readonly test: (node: AstNode) => string | undefined;
  readonly hint: string;
}

function isConstCast(node: AstNode): boolean {
  const annotation = node['typeAnnotation'];
  return (
    typeof annotation === 'object' &&
    annotation !== null &&
    nameOf((annotation as AstNode)['typeName']) === 'const'
  );
}

function weakAssertion(node: AstNode): string | undefined {
  const path = memberPath(node);
  if (path?.[0] === 'expect' && BANNED_EXPECT.has(path[1])) return `expect.${path[1]}()`;
  const property =
    node.type === 'MemberExpression' && !node['computed'] ? nameOf(node['property']) : undefined;
  return property !== undefined && BANNED_MATCHERS.has(property) ? `.${property}()` : undefined;
}

function constantAssertion(node: AstNode): string | undefined {
  if (node.type !== 'CallExpression' || nameOf(node['callee']) !== 'expect') return undefined;
  const args = node['arguments'];
  const first = Array.isArray(args) ? (args[0] as AstNode | undefined) : undefined;
  return first?.type === 'Literal' ? 'expect(<constante>)' : undefined;
}

function emptyThrow(node: AstNode): string | undefined {
  if (node.type !== 'CallExpression') return undefined;
  const callee = node['callee'];
  const property =
    typeof callee === 'object' && callee !== null
      ? nameOf((callee as AstNode)['property'])
      : undefined;
  const args = node['arguments'];
  return property === 'toThrow' && Array.isArray(args) && args.length === 0
    ? '.toThrow() sem a mensagem'
    : undefined;
}

function realTime(node: AstNode): string | undefined {
  if (
    node.type === 'NewExpression' &&
    nameOf(node['callee']) === 'Date' &&
    Array.isArray(node['arguments']) &&
    node['arguments'].length === 0
  )
    return 'new Date()';
  if (
    node.type === 'Identifier' &&
    (node['name'] === 'setTimeout' || node['name'] === 'setInterval')
  )
    return String(node['name']);
  const path = memberPath(node);
  return path && REAL_TIME.has(path.join('.')) ? path.join('.') : undefined;
}

const RULES: readonly Rule[] = [
  {
    code: 'VERBO-T004',
    test: (node) =>
      BRANCHES.has(node.type) ? 'lógica condicional (if, laço, switch, ternário, try)' : undefined,
    hint: 'Uma spec é uma lista de fatos: um caso por situação, sem lógica.',
  },
  {
    code: 'VERBO-T005',
    test: (node) => {
      const name = modifierOf(node);
      return name && ['skip', 'only', 'todo', 'skipIf', 'runIf'].includes(name)
        ? `.${name}`
        : undefined;
    },
    hint: 'Todo caso roda sempre: apague o modificador.',
  },
  {
    code: 'VERBO-T006',
    test: (node) => weakAssertion(node) ?? constantAssertion(node) ?? emptyThrow(node),
    hint: 'Afirme o valor inteiro e exato: toStrictEqual, toBe, toThrow(<mensagem>).',
  },
  {
    code: 'VERBO-T007',
    test: (node) => {
      const path = memberPath(node);
      return path?.[0] === 'vi' && BANNED_VI.has(path[1]) ? `vi.${path[1]}` : undefined;
    },
    hint: 'Sem mocks de módulo: use o dublê do provider (providers/<n>/mocks) ou passe a dependência.',
  },
  {
    code: 'VERBO-T008',
    test: realTime,
    hint: 'Sem tempo real nem aleatoriedade: injete um Clock/IdGenerator fixo.',
  },
  {
    code: 'VERBO-T009',
    test: (node) => (CASTS.has(node.type) && !isConstCast(node) ? 'cast de tipo' : undefined),
    hint: 'Monte o valor com o tipo certo, sem cast.',
  },
];

function ruleProblems(source: SourceFile, location: string): Problem[] {
  const found: Problem[] = [];
  walk(source.program, (node) => {
    RULES.forEach((rule) => {
      const what = rule.test(node);
      if (what)
        found.push(
          problem(
            rule.code,
            at(location, lineOf(source.code, node.start)),
            `Proibido numa spec: ${what}.`,
            rule.hint,
          ),
        );
    });
  });
  return found;
}

function importProblems(
  source: SourceFile,
  named: NamedSpec,
  location: string,
  files: ReadonlySet<string>,
): Problem[] {
  const uses = importsOf(source);
  const problems: Problem[] = [];
  if (!uses.some((use) => resolveImport(named.file, use.specifier, files) === named.target))
    problems.push(
      problem(
        'VERBO-T010',
        location,
        `A spec não importa o arquivo que testa (${named.target}).`,
        `Importe-o: import { … } from './${posix.basename(named.target).replace(/\.tsx?$/, '')}';`,
      ),
    );
  if (!uses.some((use) => use.specifier === 'vitest'))
    problems.push(
      problem(
        'VERBO-T011',
        location,
        'A spec não importa describe/test/expect de vitest.',
        "import { describe, expect, test } from 'vitest';",
      ),
    );
  return problems;
}

function caseProblems(source: SourceFile, named: NamedSpec, location: string): Problem[] {
  const prefix = `${named.definition.code}-${CATEGORY_CODES[named.category]}-${LEVEL_CODES[named.definition.level]}`;
  const cases = casesOf(source);
  const seen = new Set<string>();
  const problems = cases.flatMap((item) => {
    const where = at(location, item.line);
    const found: Problem[] = [];
    if (item.id === undefined || !item.id.startsWith(`${prefix}`))
      found.push(
        problem(
          'VERBO-T012',
          where,
          `O caso "${item.title}" não começa com o ID [${prefix}NN].`,
          `Comece o título com [${prefix}01], [${prefix}02]…`,
        ),
      );
    if (item.id !== undefined && seen.has(item.id))
      found.push(
        problem(
          'VERBO-T012',
          where,
          `O ID ${item.id} se repete na spec.`,
          'Cada caso tem o seu ID.',
        ),
      );
    if (item.id !== undefined) seen.add(item.id);
    if (item.assertions === 0)
      found.push(
        problem(
          'VERBO-T013',
          where,
          `O caso "${item.title}" não afirma nada.`,
          'Todo caso tem pelo menos um expect.',
        ),
      );
    return found;
  });
  if (cases.length === 0)
    problems.push(
      problem('VERBO-T013', location, 'A spec não tem casos.', 'Escreva os casos com test(…).'),
    );
  return problems;
}

/** VERBO-T004…T013 sobre uma spec já nomeada. */
export function specProblems(
  prefix: string,
  source: SourceFile,
  named: NamedSpec,
  files: ReadonlySet<string>,
): Problem[] {
  const location = `${prefix}${named.file}`;
  return [
    ...ruleProblems(source, location),
    ...importProblems(source, named, location, files),
    ...caseProblems(source, named, location),
  ];
}
