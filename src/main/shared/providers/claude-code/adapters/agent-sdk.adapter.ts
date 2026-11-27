import type { Options, SDKMessage } from '@anthropic-ai/claude-agent-sdk';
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
import { ClaudeCodeProvider } from '../claude-code.provider';

/** O `query` do Claude Agent SDK. */
type ClaudeQuery = (params: { prompt: string; options?: Options }) => AsyncIterable<SDKMessage>;

export interface AgentSdkOptions {
  /** O ambiente do app: dele só passam as variáveis que não são do Claude (nem do Anthropic). */
  readonly baseEnv: Readonly<Record<string, string | undefined>>;
  readonly runner: CommandRunner;
  readonly query: ClaudeQuery;
  /** O binário do Claude Code; por padrão, o que vem com o Agent SDK. */
  readonly binary?: string;
}

/** As variáveis que mudam de conta (credencial, pasta, endpoint): nunca vazam do app para a conta. */
const ACCOUNT_VARIABLES = /^(?:ANTHROPIC_|CLAUDE_)/;

const API_KEY_DETAIL = 'Conectada com uma API key (guardada criptografada).';

/** O binário nativo do pacote de plataforma do Agent SDK (`claude-agent-sdk-<os>-<arch>`). */
function bundledBinary(): string {
  const sdk = fileURLToPath(import.meta.resolve('@anthropic-ai/claude-agent-sdk'));
  const platform = `@anthropic-ai/claude-agent-sdk-${process.platform}-${process.arch}`;
  const manifest = createRequire(sdk).resolve(`${platform}/package.json`);
  return join(dirname(manifest), process.platform === 'win32' ? 'claude.exe' : 'claude');
}

interface AuthStatus {
  readonly loggedIn?: unknown;
  readonly authMethod?: unknown;
}

/** O Claude Code do Agent SDK, isolado por conta com `CLAUDE_CONFIG_DIR`. */
export class AgentSdkAdapter extends ClaudeCodeProvider {
  private readonly binary: string;

  constructor(private readonly options: AgentSdkOptions) {
    super();
    this.binary = options.binary ?? bundledBinary();
  }

  private environment(account: AccountEnvironment): Record<string, string> {
    const key = account.apiKey === undefined ? {} : { ANTHROPIC_API_KEY: account.apiKey };
    return isolatedEnv(this.options.baseEnv, ACCOUNT_VARIABLES, {
      CLAUDE_CONFIG_DIR: account.home,
      ...key,
    });
  }

  override async status(account: AccountEnvironment): Promise<Result<SignInStatus, AppError>> {
    if (account.apiKey !== undefined) return ok({ signedIn: true, detail: API_KEY_DETAIL });
    const output = await this.options.runner.run(
      this.binary,
      ['auth', 'status', '--json'],
      this.environment(account),
    );
    if (!output.ok) return output;
    try {
      const status = JSON.parse(output.value.stdout) as AuthStatus;
      const signedIn = status.loggedIn === true;
      const detail = signedIn
        ? `Conectada (${String(status.authMethod)}).`
        : 'Não conectada: faça o login.';
      return ok({ signedIn, detail });
    } catch {
      return fail({
        code: 'unexpected-output',
        message: `O Claude Code respondeu algo inesperado: ${output.value.stderr || output.value.stdout}`,
      });
    }
  }

  override login(account: AccountEnvironment): Promise<Result<SignInFlow, AppError>> {
    const command = [this.binary, 'auth', 'login', '--claudeai'] as const;
    return startSignIn(this.options.runner, {
      command,
      env: this.environment(account),
      apiKey: account.apiKey,
      needsCode: true,
    });
  }

  override async ask(
    account: AccountEnvironment,
    question: Question,
  ): Promise<Result<string, AppError>> {
    const messages = this.options.query({
      prompt: question.prompt,
      options: {
        cwd: question.cwd,
        env: this.environment(account),
        pathToClaudeCodeExecutable: this.binary,
        settingSources: [],
        maxTurns: 1,
        allowedTools: [],
        permissionMode: 'dontAsk',
      },
    });
    for await (const message of messages) {
      if (message.type !== 'result') continue;
      if (message.subtype === 'success' && !message.is_error) return ok(message.result);
      const reason = message.subtype === 'success' ? message.result : message.errors.join('; ');
      return fail({ code: 'ask-failed', message: `O Claude Code não respondeu: ${reason}` });
    }
    return fail({ code: 'ask-failed', message: 'O Claude Code terminou sem resposta.' });
  }
}
