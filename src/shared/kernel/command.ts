import type { AppError } from './error';
import type { Result } from './result';

/** O que um programa devolveu: o código de saída e as duas saídas. */
export interface CommandOutput {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

/** Quem roda um programa com um ambiente exato (sem herdar nada além do que recebe). */
export interface CommandRunner {
  run(
    command: string,
    args: readonly string[],
    env: Readonly<Record<string, string>>,
  ): Promise<Result<CommandOutput, AppError>>;
}

/**
 * O ambiente de uma conta: o do app sem as variáveis que mudam de conta (`blocked`: credencial,
 * pasta, endpoint), mais as da própria conta. Nada do app vaza para a conta, nem de uma conta à outra.
 */
export function isolatedEnv(
  base: Readonly<Record<string, string | undefined>>,
  blocked: RegExp,
  own: Readonly<Record<string, string>>,
): Record<string, string> {
  const inherited = Object.entries(base).filter(
    (entry): entry is [string, string] => entry[1] !== undefined && !blocked.test(entry[0]),
  );
  return { ...Object.fromEntries(inherited), ...own };
}

/** O login por assinatura de um CLI: recusado para quem usa API key, e falha quando o CLI falha. */
export async function signIn(
  runner: CommandRunner,
  command: readonly [string, ...string[]],
  env: Readonly<Record<string, string>>,
  apiKey: string | undefined,
): Promise<Result<string, AppError>> {
  if (apiKey !== undefined)
    return {
      ok: false,
      error: { code: 'login-not-needed', message: 'Esta conta usa uma API key: não há login.' },
    };
  const [binary, ...args] = command;
  const output = await runner.run(binary, args, env);
  if (!output.ok) return output;
  if (output.value.code !== 0) {
    const reason = (output.value.stderr || output.value.stdout).trim();
    return {
      ok: false,
      error: { code: 'login-failed', message: `O login não terminou: ${reason}` },
    };
  }
  return { ok: true, value: 'Login concluído.' };
}
