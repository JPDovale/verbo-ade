/**
 * O comando que abre um pull request pelo `gh`: na linha de comando (`gh pr create`, pelo Bash do
 * Claude Code ou pelo shell do Codex) ou em argumentos de uma ferramenta (`["pr", "create", …]`).
 */
const CREATE = /\bgh\s+pr\s+create\b|"pr"\s*,\s*"create"/;

/** O endereço de um pull request do GitHub. */
const PULL = /https:\/\/github\.com\/[\w-]+\/[\w.-]+\/pull\/[1-9]\d*/gi;

/** Uma linha que é só o endereço de um pull request (o que o `gh pr create` escreve no fim). */
const ONLY_PULL = /^https:\/\/github\.com\/[\w-]+\/[\w.-]+\/pull\/[1-9]\d*$/i;

/** Se a saída de um comando mostra o endereço de um pull request (sem saber ainda o comando). */
export function showsPull(output: string): boolean {
  return output.match(PULL) !== null;
}

/**
 * O pull request que um comando abriu. Com o `gh pr create` à vista, o endereço é o último que a
 * saída mostra (o `gh` o escreve no fim, depois dos avisos). O histórico guarda só o começo de um
 * comando longo (termina em `…`), e o `gh pr create` pode ter ficado de fora, depois do corpo do PR:
 * aí vale a última linha da saída que é só o endereço, como o `gh pr create` o escreve (o `gh pr
 * view` e o `gh pr list` nunca o põem sozinho numa linha; o shell pode acrescentar avisos depois).
 * Outro comando, ou sem endereço, nenhum.
 */
export function openedPull(input: string, output: string): string | undefined {
  if (CREATE.test(input)) return output.match(PULL)?.at(-1);
  if (!input.endsWith('…')) return undefined;
  return output
    .split('\n')
    .map((line) => line.trim())
    .findLast((line) => ONLY_PULL.test(line));
}
