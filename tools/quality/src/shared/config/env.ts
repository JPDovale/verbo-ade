/** As variáveis de ambiente que a ferramenta lê: o único arquivo que toca em process.env (VERBO-S010). */
export interface QualityEnv {
  /** `VERBO_APPROVED=1`: uma pessoa aprovou os achados HUMAN da política de diff neste commit. */
  readonly approved: boolean;
}

export function readEnv(
  source: Readonly<Record<string, string | undefined>> = process.env,
): QualityEnv {
  return { approved: source['VERBO_APPROVED'] === '1' };
}

/** O que nunca chega às specs: o índice e o repositório de um hook do git, e a aprovação do commit. */
const HOOK_ONLY = /^(?:GIT_|VERBO_APPROVED$)/;

/**
 * O ambiente em que as specs rodam: o do processo, sem o que só vale para o commit em andamento.
 * Dentro de um hook, `GIT_INDEX_FILE` faria o git de uma spec mexer no índice real, e
 * `VERBO_APPROVED` aprovaria os achados das specs da política de diff.
 */
export function specEnv(
  source: Readonly<Record<string, string | undefined>> = process.env,
): Record<string, string | undefined> {
  return Object.fromEntries(Object.entries(source).filter(([name]) => !HOOK_ONLY.test(name)));
}
