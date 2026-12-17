import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import { stemOf } from '../shared/paths.js';
import { problem, type Problem } from '../shared/problem.js';
import type { Target } from './packages.js';

const DEFINITIONS_FILE = '.quality/tests/definitions.json';

/**
 * As categorias de spec de um alvo. `browser` é opcional e ligada por alvo, como `validation` e `contract`
 * fora dos handlers: a spec dela roda num navegador de verdade (o projeto `browser` do Vitest) e mede o
 * que o happy-dom não mede, como as caixas do layout.
 */
export const CATEGORIES = ['business', 'validation', 'contract', 'browser'] as const;
export type Category = (typeof CATEGORIES)[number];

/** As categorias que todo handler tem ligadas (os outros alvos, só `business`). */
const HANDLER_CATEGORIES: readonly Category[] = ['business', 'validation', 'contract'];

const definitionSchema = z.strictObject({
  code: z.string(),
  categories: z.strictObject({
    business: z.boolean(),
    validation: z.boolean(),
    contract: z.boolean(),
    browser: z.boolean().optional(),
  }),
  level: z.enum(['unit', 'e2e']),
});

const definitionsSchema = z.strictObject({
  version: z.literal(1),
  targets: z.record(z.string(), definitionSchema),
});

export type Definition = z.infer<typeof definitionSchema>;
export type Definitions = z.infer<typeof definitionsSchema>;

const CODE = /^[A-Z0-9]{2,6}$/;

function emptyDefinitions(): Definitions {
  return { version: 1, targets: {} };
}

export function readDefinitions(root: string): Definitions {
  const file = join(root, DEFINITIONS_FILE);
  if (!existsSync(file)) return emptyDefinitions();
  return definitionsSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
}

export function writeDefinitions(root: string, definitions: Definitions): void {
  const file = join(root, DEFINITIONS_FILE);
  mkdirSync(dirname(file), { recursive: true });
  const sorted = Object.fromEntries(
    Object.entries(definitions.targets).toSorted(([a], [b]) => a.localeCompare(b)),
  );
  writeFileSync(file, `${JSON.stringify({ version: 1, targets: sorted }, null, 2)}\n`);
}

function required(target: Target): readonly Category[] {
  return target.handler ? HANDLER_CATEGORIES : ['business'];
}

function definitionProblems(
  location: string,
  target: Target,
  definition: Definition,
  owners: ReadonlyMap<string, string>,
): Problem[] {
  const problems: Problem[] = [];
  const hint = 'Corrija .quality/tests/definitions.json (ou rode `pnpm test sync`).';
  if (!CODE.test(definition.code))
    problems.push(
      problem(
        'VERBO-T001',
        location,
        `Código "${definition.code}" inválido (2 a 6 letras maiúsculas ou dígitos).`,
        hint,
      ),
    );
  const owner = owners.get(definition.code);
  if (owner !== undefined && owner !== target.file)
    problems.push(
      problem('VERBO-T001', location, `O código "${definition.code}" também é de ${owner}.`, hint),
    );
  required(target)
    .filter((category) => !definition.categories[category])
    .forEach((category) =>
      problems.push(
        problem(
          'VERBO-T001',
          location,
          `A categoria ${category} é obrigatória para ${target.file} e não pode ser desligada.`,
          hint,
        ),
      ),
    );
  return problems;
}

/** VERBO-T001: as definições batem com os alvos: um por alvo, código único, categorias obrigatórias ligadas. */
export function validateDefinitions(
  prefix: string,
  targets: readonly Target[],
  definitions: Definitions,
): Problem[] {
  const location = `${prefix}${DEFINITIONS_FILE}`;
  const byFile = new Set(targets.map((target) => target.file));
  const owners = new Map<string, string>();
  Object.entries(definitions.targets).forEach(([file, definition]) => {
    if (!owners.has(definition.code)) owners.set(definition.code, file);
  });
  const missing = targets
    .filter((target) => !(target.file in definitions.targets))
    .map((target) =>
      problem(
        'VERBO-T001',
        `${prefix}${target.file}`,
        'O arquivo não tem definição de teste.',
        'Rode `pnpm test sync` e escreva as specs.',
      ),
    );
  const stale = Object.keys(definitions.targets)
    .filter((file) => !byFile.has(file))
    .map((file) =>
      problem(
        'VERBO-T001',
        location,
        `${file} está nas definições, mas não é (mais) um alvo de teste.`,
        'Rode `pnpm test sync`.',
      ),
    );
  const invalid = targets.flatMap((target) => {
    const definition = definitions.targets[target.file];
    return definition ? definitionProblems(location, target, definition, owners) : [];
  });
  return [...missing, ...stale, ...invalid];
}

/** Um código novo a partir do nome do arquivo, que nenhum outro alvo usa. */
function codeFor(file: string, taken: ReadonlySet<string>): string {
  const letters = stemOf(file)
    .replace(/[^a-z0-9]/g, '')
    .toUpperCase();
  const base = letters.slice(0, 6).padEnd(2, 'X');
  if (!taken.has(base)) return base;
  const prefix = base.slice(0, 4);
  const free = Array.from({ length: 100 }, (_, index) => `${prefix}${index}`).find(
    (code) => !taken.has(code),
  );
  if (free === undefined) throw new Error(`Sem código livre para ${file}.`);
  return free;
}

export interface Synced {
  readonly definitions: Definitions;
  readonly added: readonly string[];
  readonly removed: readonly string[];
}

/** As definições acompanhando os alvos: cria as que faltam (com as categorias obrigatórias) e tira as que sobram. */
export function syncDefinitions(targets: readonly Target[], current: Definitions): Synced {
  const files = new Set(targets.map((target) => target.file));
  const kept = Object.entries(current.targets).filter(([file]) => files.has(file));
  const taken = new Set(kept.map(([, definition]) => definition.code));
  const added = targets.filter((target) => !(target.file in current.targets));
  const created = added.map((target) => {
    const code = codeFor(target.file, taken);
    taken.add(code);
    const categories = { business: true, validation: target.handler, contract: target.handler };
    return [target.file, { code, categories, level: 'unit' }] as const;
  });
  return {
    definitions: { version: 1, targets: Object.fromEntries([...kept, ...created]) },
    added: added.map((target) => target.file),
    removed: Object.keys(current.targets).filter((file) => !files.has(file)),
  };
}
