import { readEnv } from '../shared/config/env.js';
import { blocking, diffFindings } from '../diff/policy.js';
import { changesOf, type DiffMode } from '../diff/changes.js';
import { outcomeOf, type Outcome } from './outcome.js';

/** `diff`: a política de diff sobre o que mudou. */
export function checkDiff(root: string, mode: DiffMode, approved = readEnv().approved): Outcome {
  const findings = diffFindings(changesOf(root, mode));
  const blocked = blocking(findings, approved);
  const human = findings.filter((item) => item.level === 'HUMAN').length;
  const passDetail = human > 0 ? `${human} achado(s) HUMAN aprovado(s)` : 'nada a revisar';
  return outcomeOf('diff', blocked, passDetail);
}
