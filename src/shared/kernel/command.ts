import type { AppError } from './error';
import type { Result } from './result';

/** O que um programa devolveu: o código de saída e as duas saídas. */
export interface CommandOutput {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

/** Um programa rodando, com quem conversar: a saída chega aos poucos e a entrada recebe texto. */
export interface RunningCommand {
  /** Cada pedaço da saída (stdout e stderr), na ordem em que chega. */
  onOutput(listener: (text: string) => void): void;
  write(text: string): void;
  kill(): void;
  /** Termina com o programa: o código de saída e tudo o que ele escreveu. */
  readonly exit: Promise<Result<CommandOutput, AppError>>;
}

/**
 * O que do ambiente do servidor não vai para a aplicação de um sandbox: as variáveis do próprio Verbo
 * e as credenciais dos provedores e do git (a aplicação recebe só o que a receita der).
 */
export const SANDBOX_BLOCKED =
  /^(?:VERBO_|ANTHROPIC_|CLAUDE|OPENAI_|CODEX_|GH_|GITHUB_|GIT_|ELECTRON_)/;

/** Quem roda um programa com um ambiente exato (sem herdar nada além do que recebe). */
export interface CommandRunner {
  run(
    command: string,
    args: readonly string[],
    env: Readonly<Record<string, string>>,
  ): Promise<Result<CommandOutput, AppError>>;
  /** Roda um programa interativo (um login): a entrada fica aberta. */
  start(
    command: string,
    args: readonly string[],
    env: Readonly<Record<string, string>>,
  ): Result<RunningCommand, AppError>;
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

/** O login por assinatura de um CLI, em andamento: o navegador já tem para onde ir. */
export interface SignInFlow {
  /** A página do provedor em que a pessoa entra na conta. */
  readonly url: string;
  /** Se o provedor pode mostrar um código para colar de volta (o Claude Code mostra; o Codex volta sozinho). */
  readonly needsCode: boolean;
  /** O código de uso único que o CLI mostrou para a pessoa digitar na página (um login por dispositivo). */
  readonly userCode?: string;
  /** Entrega ao CLI o código que o provedor mostrou. */
  readonly answer: (code: string) => void;
  /** Desiste do login (o CLI é encerrado). */
  readonly cancel: () => void;
  /** Termina quando o CLI termina: ok se a conta entrou. */
  readonly done: Promise<Result<void, AppError>>;
}

/** O caractere que abre as cores do terminal (ESC). */
const ESCAPE = String.fromCharCode(27);

/** Uma cor (ou outro comando) do terminal: o ESC, o colchete, os números e a letra que a fecha. */
const TERMINAL_CODE = new RegExp(`${ESCAPE}\\[[0-9;]*[A-Za-z]`, 'g');

/** A saída sem as cores do terminal: cada uma (e cada ESC solto) vira um espaço. */
function plain(output: string): string {
  return output.replace(TERMINAL_CODE, ' ').split(ESCAPE).join(' ');
}

/**
 * A primeira URL https já completa da saída: só conta quando algo (um espaço, uma quebra, uma cor
 * do terminal) a encerra, para não pegar meia URL que chegou partida. A do localhost é http e fica
 * de fora.
 */
function firstUrl(output: string): string | undefined {
  return /https:\/\/\S+(?=\s)/.exec(plain(output))?.[0];
}

/** O código de uso único da saída, já completo: só conta quando algo vem depois dele. */
function wholeCode(output: string, pattern: RegExp): string | undefined {
  const text = plain(output);
  const found = pattern.exec(text);
  return found && found.index + found[0].length < text.length ? found[0] : undefined;
}

/** Como rodar o login de um CLI: o programa, o ambiente da conta e o que o provedor faz no fim. */
export interface SignInCommand {
  readonly command: readonly [string, ...string[]];
  readonly env: Readonly<Record<string, string>>;
  /** A API key da conta, se ela usa uma (aí não há login). */
  readonly apiKey: string | undefined;
  readonly needsCode: boolean;
  /**
   * O código de uso único que o CLI mostra junto da URL (um login por dispositivo): como ele aparece
   * na saída, sem as cores do terminal, e o prazo para ele aparecer (termina quando o prazo estoura;
   * quem chama arma o timer e o desarma quando o login volta).
   */
  readonly userCode?: { readonly pattern: RegExp; readonly deadline: Promise<void> };
}

/** O que o CLI mostrou antes de o login seguir no navegador: a página e, se pedido, o código. */
interface Shown {
  readonly url: string;
  readonly userCode: string | undefined;
}

/** A página e o código (quando há um padrão), se a saída já mostrou os dois. */
function shownIn(output: string, pattern: RegExp | undefined): Shown | undefined {
  const url = firstUrl(output);
  if (url === undefined) return undefined;
  if (pattern === undefined) return { url, userCode: undefined };
  const userCode = wholeCode(output, pattern);
  return userCode === undefined ? undefined : { url, userCode };
}

function failed(code: string, message: string): { ok: false; error: AppError } {
  return { ok: false, error: { code, message } };
}

/** Por que o CLI terminou sem a conta entrar: a última coisa que ele disse. */
function reasonOf(output: CommandOutput): string {
  const said = (output.stderr || output.stdout).trim();
  return said.slice(said.lastIndexOf('\n') + 1);
}

/**
 * Começa o login por assinatura de um CLI: devolve o fluxo assim que o CLI mostra a URL do provedor
 * e, num login por dispositivo, o código de uso único (ou falha, se ele terminar antes ou se o código
 * não vier no prazo; aí o CLI é encerrado). Recusado para quem usa API key.
 */
export async function startSignIn(
  runner: CommandRunner,
  { command, env, apiKey, needsCode, userCode }: SignInCommand,
): Promise<Result<SignInFlow, AppError>> {
  if (apiKey !== undefined)
    return failed('login-not-needed', 'Esta conta usa uma API key: não há login.');
  const [binary, ...args] = command;
  const started = runner.start(binary, args, env);
  if (!started.ok) return started;
  const running = started.value;
  const done = running.exit.then((exit): Result<void, AppError> => {
    if (!exit.ok) return exit;
    return exit.value.code === 0
      ? { ok: true, value: undefined }
      : failed('login-failed', `O login não terminou: ${reasonOf(exit.value)}`);
  });
  const pattern = userCode?.pattern;
  const shown = await new Promise<Shown | 'ended' | 'expired'>((resolve) => {
    let seen = '';
    running.onOutput((text) => {
      seen += text;
      const found = shownIn(seen, pattern);
      if (found) resolve(found);
    });
    void running.exit.then(() => resolve(shownIn(`${seen}\n`, pattern) ?? 'ended'));
    void userCode?.deadline.then(() => resolve('expired'));
  });
  if (shown === 'expired') {
    running.kill();
    return failed('login-failed', 'O CLI não mostrou o código a tempo.');
  }
  if (shown === 'ended') {
    const ended = await done;
    return ended.ok ? failed('login-failed', 'O CLI terminou sem abrir o login.') : ended;
  }
  return {
    ok: true,
    value: {
      url: shown.url,
      needsCode,
      ...(shown.userCode === undefined ? {} : { userCode: shown.userCode }),
      answer: (code) => running.write(`${code.trim()}\n`),
      cancel: () => running.kill(),
      done,
    },
  };
}
