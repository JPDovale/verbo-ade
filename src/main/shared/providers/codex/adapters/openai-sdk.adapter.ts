import type { CodexOptions, ThreadOptions } from '@openai/codex-sdk';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isolatedEnv,
  startSignIn,
  type CommandRunner,
  type SignInFlow,
} from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type {
  AccountEnvironment,
  Question,
  SignInStatus,
} from '../../../../../shared/schemas/connection.schema';
import { CodexProvider } from '../codex.provider';

/** A parte do `Codex` do SDK que o adapter usa: uma conversa, um turno. */
type CodexFactory = (options: CodexOptions) => {
  startThread(options?: ThreadOptions): { run(input: string): Promise<{ finalResponse: string }> };
};

export interface OpenaiSdkOptions {
  /** O ambiente do app: dele só passam as variáveis que não são do Codex (nem da OpenAI). */
  readonly baseEnv: Readonly<Record<string, string | undefined>>;
  readonly runner: CommandRunner;
  readonly codex: CodexFactory;
  /** O binário do Codex; por padrão, o que vem com o `@openai/codex` do SDK. */
  readonly binary?: string;
}

const ACCOUNT_VARIABLES = /^(?:OPENAI_|CODEX_)/;

/** O alvo do binário dentro do pacote de plataforma (`@openai/codex-<os>-<arch>`) de cada sistema. */
const TARGETS: Readonly<Record<string, string>> = {
  'linux-x64': 'x86_64-unknown-linux-musl',
  'linux-arm64': 'aarch64-unknown-linux-musl',
  'darwin-x64': 'x86_64-apple-darwin',
  'darwin-arm64': 'aarch64-apple-darwin',
  'win32-x64': 'x86_64-pc-windows-msvc',
  'win32-arm64': 'aarch64-pc-windows-msvc',
};

/** O binário nativo que o SDK usa (`vendor/<alvo>/bin/codex` do pacote de plataforma). */
function bundledBinary(): string {
  const platform = `${process.platform}-${process.arch}`;
  const target = TARGETS[platform];
  if (!target) throw new Error(`O Codex não tem binário para ${platform}.`);
  const sdk = fileURLToPath(import.meta.resolve('@openai/codex-sdk'));
  const codex = createRequire(sdk).resolve('@openai/codex/package.json');
  const manifest = createRequire(codex).resolve(`@openai/codex-${platform}/package.json`);
  const name = process.platform === 'win32' ? 'codex.exe' : 'codex';
  return join(dirname(manifest), 'vendor', target, 'bin', name);
}

/** O Codex do SDK oficial, isolado por conta com `CODEX_HOME`. */
export class OpenaiSdkAdapter extends CodexProvider {
  private readonly binary: string;

  constructor(private readonly options: OpenaiSdkOptions) {
    super();
    this.binary = options.binary ?? bundledBinary();
  }

  private environment(account: AccountEnvironment): Record<string, string> {
    return isolatedEnv(this.options.baseEnv, ACCOUNT_VARIABLES, { CODEX_HOME: account.home });
  }

  override async status(account: AccountEnvironment): Promise<Result<SignInStatus, AppError>> {
    if (account.apiKey !== undefined)
      return ok({ signedIn: true, detail: 'Conectada com uma API key (guardada criptografada).' });
    const output = await this.options.runner.run(
      this.binary,
      ['login', 'status'],
      this.environment(account),
    );
    if (!output.ok) return output;
    const text = `${output.value.stdout}${output.value.stderr}`.trim().split('\n').at(-1) ?? '';
    return ok({ signedIn: output.value.code === 0, detail: text || 'Sem resposta do Codex.' });
  }

  override login(account: AccountEnvironment): Promise<Result<SignInFlow, AppError>> {
    return startSignIn(this.options.runner, {
      command: [this.binary, 'login'],
      env: this.environment(account),
      apiKey: account.apiKey,
      needsCode: false,
    });
  }

  override async ask(
    account: AccountEnvironment,
    question: Question,
  ): Promise<Result<string, AppError>> {
    const key = account.apiKey === undefined ? {} : { apiKey: account.apiKey };
    const codex = this.options.codex({
      codexPathOverride: this.binary,
      env: this.environment(account),
      ...key,
    });
    try {
      const thread = codex.startThread({
        workingDirectory: question.cwd,
        skipGitRepoCheck: true,
        sandboxMode: 'read-only',
        approvalPolicy: 'never',
      });
      const turn = await thread.run(question.prompt);
      return ok(turn.finalResponse);
    } catch (error) {
      return fail({
        code: 'ask-failed',
        message: `O Codex não respondeu: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }
}
