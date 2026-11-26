import type { Manifest } from '../shared/manifest.js';
import { structureProblems } from '../structure/check.js';
import { outcomeOf, type Outcome } from './outcome.js';

/** `structure`: as regras IMAGO-S sobre o app e as ferramentas. */
export function checkStructure(root: string, manifest: Manifest): Outcome {
  return outcomeOf('structure', structureProblems(root, manifest), 'a estrutura segue o manifesto');
}
