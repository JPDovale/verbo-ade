import { at, problem, type Problem } from '../shared/problem.js';
import { caseLosses, mutationLosses, type Baseline } from '../tests/baseline.js';
import type { Definitions } from '../tests/definitions.js';
import type { Change } from './changes.js';

type Level = 'FIX' | 'HUMAN';

export interface Finding extends Problem {
  readonly level: Level;
}

function finding(level: Level, location: string, message: string, hint: string): Finding {
  return {
    ...problem(level === 'FIX' ? 'diff-fix' : 'diff-human', location, message, hint),
    level,
  };
}

const CODE = /\.(?:[cm]?[jt]sx?|mts)$/;

/** Linhas que desligam uma checagem ou apagam um tipo. Os padrões não se escrevem por extenso aqui. */
const ESCAPE_HATCHES: readonly { readonly pattern: RegExp; readonly label: string }[] = [
  { pattern: /(?:es|ox)lint-disable/, label: 'supressão de lint' },
  { pattern: /@ts-(?:ignore|expect-error|nocheck)\b/, label: 'supressão do TypeScript' },
  { pattern: /prettier-(?:ignore)/, label: 'supressão do Prettier' },
  { pattern: /jscpd:(?:ignore)/, label: 'supressão do jscpd' },
  { pattern: /\bas\s+any\b/, label: 'cast para any' },
  { pattern: /\bas\s+unknown\s+as\b/, label: 'cast duplo (unknown)' },
];

function escapeHatches(change: Change): Finding[] {
  if (!CODE.test(change.path)) return [];
  return change.added.flatMap((added) =>
    ESCAPE_HATCHES.filter((hatch) => hatch.pattern.test(added.text)).map((hatch) =>
      finding(
        'FIX',
        at(change.path, added.line),
        `Linha nova com ${hatch.label}.`,
        'Corrija o problema em vez de escondê-lo. Se não tiver como, pare e pergunte a uma pessoa.',
      ),
    ),
  );
}

/** Arquivos que definem os gates: mudar qualquer um exige uma pessoa. */
const GUARDED = [
  /^\.oxlintrc\.json$/,
  /^\.prettierrc\.json$/,
  /^\.prettierignore$/,
  /^tsconfig\.base\.json$/,
  /^vitest\.config\.mts$/,
  /^tools\/quality\/vitest\.config\.mts$/,
  /^\.quality\/quality\.json$/,
  /^\.quality\/hooks\//,
  /^tools\/quality\/src\//,
  /^\.github\//,
];

function guarded(change: Change): Finding[] {
  if (!GUARDED.some((pattern) => pattern.test(change.path))) return [];
  return [
    finding(
      'HUMAN',
      change.path,
      'Mudança num arquivo que define os gates de qualidade.',
      'Uma pessoa revisa e aprova (IMAGO_APPROVED=1 no commit).',
    ),
  ];
}

type Dependencies = Readonly<Record<string, string>>;

function dependenciesOf(content: string | undefined): Dependencies {
  if (content === undefined) return {};
  const manifest = JSON.parse(content) as {
    dependencies?: Dependencies;
    devDependencies?: Dependencies;
    optionalDependencies?: Dependencies;
  };
  return {
    ...manifest.dependencies,
    ...manifest.devDependencies,
    ...manifest.optionalDependencies,
  };
}

const EXACT = /^(?:\d+\.\d+\.\d+(?:-[\w.]+)?|workspace:\*)$/;

function dependencies(change: Change): Finding[] {
  if (!change.path.endsWith('package.json') || change.after === undefined) return [];
  const before = dependenciesOf(change.before);
  const after = dependenciesOf(change.after);
  const ranges = Object.entries(after)
    .filter(([, version]) => !EXACT.test(version))
    .map(([name, version]) =>
      finding(
        'FIX',
        change.path,
        `"${name}": "${version}" não é uma versão exata.`,
        'Use a versão exata (x.y.z) ou workspace:*.',
      ),
    );
  const added = Object.keys(after)
    .filter((name) => !(name in before))
    .map((name) =>
      finding(
        'HUMAN',
        change.path,
        `Dependência nova: ${name}.`,
        'Uma pessoa aprova cada dependência nova (IMAGO_APPROVED=1 no commit).',
      ),
    );
  return [...ranges, ...added];
}

function parsed<T>(content: string | undefined): T | undefined {
  return content === undefined ? undefined : (JSON.parse(content) as T);
}

function definitionLosses(change: Change): Finding[] {
  if (!change.path.endsWith('.quality/tests/definitions.json')) return [];
  const before = parsed<Definitions>(change.before)?.targets ?? {};
  const after = parsed<Definitions>(change.after)?.targets ?? {};
  return Object.entries(before).flatMap(([file, definition]) => {
    const now = after[file];
    if (!now)
      return [
        finding(
          'HUMAN',
          change.path,
          `O alvo ${file} saiu das definições.`,
          'Uma pessoa confirma que o arquivo deixou de existir (IMAGO_APPROVED=1).',
        ),
      ];
    const categories = (['business', 'validation', 'contract'] as const)
      .filter((category) => definition.categories[category] && !now.categories[category])
      .map((category) =>
        finding(
          'HUMAN',
          change.path,
          `A categoria ${category} de ${file} foi desligada.`,
          'Uma pessoa aprova desligar uma categoria (IMAGO_APPROVED=1).',
        ),
      );
    const leftMutation =
      definition.level === 'unit' && now.level === 'e2e'
        ? [
            finding(
              'HUMAN',
              change.path,
              `${file} passou a e2e: sai da mutação.`,
              'Uma pessoa confirma que o arquivo só conduz um programa externo, sem lógica própria (IMAGO_APPROVED=1).',
            ),
          ]
        : [];
    return [...categories, ...leftMutation];
  });
}

function baselineLosses(change: Change): Finding[] {
  if (!change.path.endsWith('.quality/tests/baseline.json') || change.before === undefined)
    return [];
  const before = parsed<Baseline>(change.before);
  const after = parsed<Baseline>(change.after);
  if (!before || !after) return [];
  return [
    ...caseLosses(before.cases, after.cases),
    ...mutationLosses(before.mutation, after.mutation),
  ].map((loss) =>
    finding(
      'HUMAN',
      change.path,
      `Perda na baseline: ${loss}.`,
      'Uma pessoa aprova a perda (IMAGO_APPROVED=1).',
    ),
  );
}

/** A política de diff: achados FIX bloqueiam; HUMAN passam com aprovação. */
export function diffFindings(changes: readonly Change[]): Finding[] {
  return changes.flatMap((change) => [
    ...escapeHatches(change),
    ...guarded(change),
    ...dependencies(change),
    ...definitionLosses(change),
    ...baselineLosses(change),
  ]);
}

/** O que bloqueia: todo FIX, e os HUMAN sem aprovação. */
export function blocking(findings: readonly Finding[], approved: boolean): Finding[] {
  return findings.filter((item) => item.level === 'FIX' || !approved);
}
