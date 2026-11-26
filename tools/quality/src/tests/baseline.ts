import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import { problem, type Problem } from '../shared/problem.js';

export const BASELINE_FILE = '.quality/tests/baseline.json';

const scoreSchema = z.strictObject({
  score: z.number(),
  mutants: z.number(),
  survived: z.number(),
});

const baselineSchema = z.strictObject({
  version: z.literal(1),
  /** ID do caso → spec e número de asserções. */
  cases: z.record(z.string(), z.strictObject({ spec: z.string(), assertions: z.number() })),
  /** Alvo → score de mutação registrado. */
  mutation: z.record(z.string(), scoreSchema),
});

export type Baseline = z.infer<typeof baselineSchema>;
export type MutationScore = z.infer<typeof scoreSchema>;

function emptyBaseline(): Baseline {
  return { version: 1, cases: {}, mutation: {} };
}

export function readBaseline(root: string): Baseline {
  const file = join(root, BASELINE_FILE);
  if (!existsSync(file)) return emptyBaseline();
  return baselineSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
}

function sorted<T>(record: Readonly<Record<string, T>>): Record<string, T> {
  return Object.fromEntries(Object.entries(record).toSorted(([a], [b]) => a.localeCompare(b)));
}

export function writeBaseline(root: string, baseline: Baseline): void {
  const file = join(root, BASELINE_FILE);
  mkdirSync(dirname(file), { recursive: true });
  const content = {
    version: 1,
    cases: sorted(baseline.cases),
    mutation: sorted(baseline.mutation),
  };
  writeFileSync(file, `${JSON.stringify(content, null, 2)}\n`);
}

/** O que se perdeu de uma baseline para a outra: casos que sumiram, asserções a menos. */
export function caseLosses(before: Baseline['cases'], after: Baseline['cases']): string[] {
  return Object.entries(before).flatMap(([id, record]) => {
    const now = after[id];
    if (!now) return [`o caso ${id} (${record.spec}) sumiu`];
    return now.assertions < record.assertions
      ? [`o caso ${id} caiu de ${record.assertions} para ${now.assertions} asserções`]
      : [];
  });
}

/** Scores de mutação que caíram (ou alvos que perderam o score). */
export function mutationLosses(
  before: Baseline['mutation'],
  after: Baseline['mutation'],
): string[] {
  return Object.entries(before).flatMap(([target, score]) => {
    const now = after[target];
    if (!now) return [];
    return now.score < score.score
      ? [`o score de mutação de ${target} caiu de ${score.score}% para ${now.score}%`]
      : [];
  });
}

/** IMAGO-T015 (perdas sem aprovação) e IMAGO-T016 (baseline que não bate com as specs). */
export function baselineProblems(
  location: string,
  recorded: Baseline,
  current: Baseline['cases'],
): Problem[] {
  const losses = caseLosses(recorded.cases, current).map((loss) =>
    problem(
      'IMAGO-T015',
      location,
      `Perda de teste: ${loss}.`,
      'Restaure o caso. Se a perda é intencional, uma pessoa roda `pnpm test --accept-losses` e aprova o commit.',
    ),
  );
  if (losses.length > 0) return losses;
  const stale = JSON.stringify(sorted(recorded.cases)) !== JSON.stringify(sorted(current));
  return stale
    ? [
        problem(
          'IMAGO-T016',
          location,
          'A baseline não bate com as specs atuais.',
          'Rode `pnpm test` para gravá-la.',
        ),
      ]
    : [];
}
