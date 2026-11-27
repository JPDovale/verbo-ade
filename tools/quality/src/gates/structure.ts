import type { Manifest } from '../shared/manifest.js';
import { structureProblems } from '../structure/check.js';
import { outcomeOf, type Outcome } from './outcome.js';

/** `structure`: as regras VERBO-S sobre o app e as ferramentas. */
export async function checkStructure(root: string, manifest: Manifest): Promise<Outcome> {
  return outcomeOf(
    'structure',
    await structureProblems(root, manifest),
    'a estrutura segue o manifesto',
  );
}
