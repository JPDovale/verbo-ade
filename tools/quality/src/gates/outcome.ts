import type { Problem } from '../shared/problem.js';

/** O resultado de um gate. */
export interface Outcome {
  readonly name: string;
  readonly status: 'pass' | 'fail' | 'skip';
  readonly detail: string;
  readonly problems: readonly Problem[];
}

export function outcomeOf(
  name: string,
  problems: readonly Problem[],
  passDetail: string,
  failDetail = `${problems.length} problema(s)`,
): Outcome {
  return problems.length === 0
    ? { name, status: 'pass', detail: passDetail, problems }
    : { name, status: 'fail', detail: failDetail, problems };
}
