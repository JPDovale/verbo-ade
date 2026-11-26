import type { Outcome } from '../gates/outcome.js';
import type { Problem } from '../shared/problem.js';

const MARKS: Readonly<Record<Outcome['status'], string>> = { pass: '✔', fail: '✖', skip: '–' };

export function formatProblem(item: Problem): string {
  return `    ${item.code}  ${item.location}\n      ${item.message}\n      → ${item.hint}`;
}

/** Uma linha por gate e, nos reprovados, cada problema com a correção. */
export function formatOutcome(outcome: Outcome): string {
  const head = `${MARKS[outcome.status]} ${outcome.name.padEnd(12)} ${outcome.detail}`;
  return [head, ...outcome.problems.map(formatProblem)].join('\n');
}

export function formatSummary(outcomes: readonly Outcome[]): string {
  const failed = outcomes
    .filter((outcome) => outcome.status === 'fail')
    .map((outcome) => outcome.name);
  return failed.length === 0
    ? `\nTodos os gates passaram (${outcomes.length}).`
    : `\nReprovado em: ${failed.join(', ')}.`;
}
