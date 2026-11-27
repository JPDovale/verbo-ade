import type { Options, SDKMessage, SDKUserMessage } from '@anthropic-ai/claude-agent-sdk';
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
  MediaType,
  Turn,
  TurnEvent,
  TurnOutcome,
} from '../../../../../shared/schemas/chat.schema';
import type {
  AccountEnvironment,
  Question,
  SignInStatus,
} from '../../../../../shared/schemas/connection.schema';
import { ClaudeCodeProvider } from '../claude-code.provider';

/** O `query` do Claude Agent SDK: uma pergunta em texto, ou as mensagens de um chat. */
type ClaudeQuery = (params: {
  prompt: string | AsyncIterable<SDKUserMessage>;
  options?: Options;
}) => AsyncIterable<SDKMessage>;

/** O quanto da entrada de uma ferramenta vira resumo no histórico. */
const INPUT_LIMIT = 400;
/** O quanto do resultado de uma ferramenta vira resumo (a saída inteira vai para `outputs/`). */
const SUMMARY_LIMIT = 200;

const MEDIA_TYPES: readonly MediaType[] = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

function clip(text: string, limit: number): string {
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

/** O campo de texto da entrada de uma ferramenta, quando ela tem um. */
function field(input: unknown, name: string): string | undefined {
  if (typeof input !== 'object' || input === null) return undefined;
  const value: unknown = Reflect.get(input, name);
  return typeof value === 'string' ? value : undefined;
}

/** O resumo da entrada de uma ferramenta: o comando, o arquivo ou o padrão; senão, o JSON. */
function describeInput(input: unknown): string {
  const known = ['command', 'file_path', 'pattern', 'url', 'query']
    .map((name) => field(input, name))
    .find((value) => value !== undefined);
  return clip(known ?? JSON.stringify(input) ?? '', INPUT_LIMIT);
}

/** A mensagem do usuário de um turno: as imagens e o texto. */
async function* promptOf(turn: Turn): AsyncIterable<SDKUserMessage> {
  const images = turn.images.map((image) => ({
    type: 'image' as const,
    source: { type: 'base64' as const, media_type: image.mediaType, data: image.data },
  }));
  yield {
    type: 'user',
    message: { role: 'user', content: [...images, { type: 'text', text: turn.prompt }] },
    parent_tool_use_id: null,
  };
}

type AssistantBlock = Extract<SDKMessage, { type: 'assistant' }>['message']['content'][number];

/** Um bloco do assistente: texto, raciocínio ou a chamada de uma ferramenta. */
function assistantEvent(block: AssistantBlock): TurnEvent | undefined {
  if (block.type === 'text') return { type: 'text', text: block.text };
  if (block.type === 'thinking') return { type: 'reasoning', text: block.thinking };
  if (block.type !== 'tool_use') return undefined;
  return { type: 'tool', call: block.id, name: block.name, input: describeInput(block.input) };
}

type UserContent = SDKUserMessage['message']['content'];
type UserBlock = Exclude<UserContent, string>[number];
type ResultBlock = Extract<UserBlock, { type: 'tool_result' }>;
type ResultPart = Exclude<NonNullable<ResultBlock['content']>, string>[number];

function partText(part: ResultPart): string[] {
  return part.type === 'text' ? [part.text] : [];
}

/** As imagens em base64 de um resultado (as que o chat sabe mostrar). */
function partImage(part: ResultPart): TurnEvent[] {
  if (part.type !== 'image' || part.source.type !== 'base64') return [];
  const { source } = part;
  const mediaType = MEDIA_TYPES.find((type) => type === source.media_type);
  return mediaType ? [{ type: 'image', mediaType, data: source.data }] : [];
}

/** O resultado de uma ferramenta: o resumo, a saída inteira e as imagens que ela trouxe. */
function resultEvents(block: ResultBlock): TurnEvent[] {
  const parts = typeof block.content === 'string' ? [] : (block.content ?? []);
  const output =
    typeof block.content === 'string' ? block.content : parts.flatMap(partText).join('\n');
  const firstLine = output.trim().split('\n')[0] ?? '';
  return [
    {
      type: 'result',
      call: block.tool_use_id,
      ok: block.is_error !== true,
      summary: clip(firstLine, SUMMARY_LIMIT),
      output,
    },
    ...parts.flatMap(partImage),
  ];
}

/** O que uma mensagem do SDK vira no histórico (o fim do turno é tratado à parte). */
function eventsOf(message: SDKMessage): TurnEvent[] {
  if (message.type === 'assistant')
    return message.message.content.flatMap((block) => assistantEvent(block) ?? []);
  if (message.type !== 'user' || typeof message.message.content === 'string') return [];
  return message.message.content.flatMap((block) =>
    block.type === 'tool_result' ? resultEvents(block) : [],
  );
}

type ClaudeRuntime = Extract<Turn['runtime'], { provider: 'claude-code' }>;

/** O que o chat escolheu, nas opções do SDK: modelo, esforço, permissões e a sessão a continuar. */
function chatOptions(runtime: ClaudeRuntime, session: string | undefined): Options {
  const bypass =
    runtime.permissionMode === 'bypassPermissions' ? { allowDangerouslySkipPermissions: true } : {};
  return {
    model: runtime.model,
    effort: runtime.effort,
    permissionMode: runtime.permissionMode,
    allowedTools: runtime.allowedTools,
    disallowedTools: runtime.disallowedTools,
    ...bypass,
    ...(session === undefined ? {} : { resume: session }),
  };
}

/** O fim do turno: se deu certo e, se não, o porquê. */
function ending(message: Extract<SDKMessage, { type: 'result' }>): TurnEvent | undefined {
  if (message.subtype === 'success')
    return message.is_error ? { type: 'error', message: message.result } : undefined;
  return { type: 'error', message: message.errors.join('; ') || message.subtype };
}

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

  override async converse(
    account: AccountEnvironment,
    turn: Turn,
    emit: (event: TurnEvent) => void,
  ): Promise<Result<TurnOutcome, AppError>> {
    const { runtime } = turn;
    if (runtime.provider !== 'claude-code')
      return fail({
        code: 'wrong-provider',
        message: `Este chat roda no ${runtime.provider}, não no Claude Code.`,
      });
    const controller = new AbortController();
    turn.onStop(() => controller.abort());
    const options: Options = {
      ...chatOptions(runtime, turn.session),
      cwd: turn.cwd,
      env: this.environment(account),
      pathToClaudeCodeExecutable: this.binary,
      settingSources: [],
      abortController: controller,
    };
    let session = turn.session;
    try {
      const messages = this.options.query({ prompt: promptOf(turn), options });
      for await (const message of messages) {
        session = message.session_id || session;
        eventsOf(message).forEach(emit);
        if (message.type !== 'result') continue;
        const failure = ending(message);
        if (failure) emit(failure);
        return ok({ session, ok: failure === undefined });
      }
      return ok({ session, ok: false });
    } catch (error) {
      if (controller.signal.aborted) return ok({ session, ok: false });
      return fail({
        code: 'converse-failed',
        message: `O Claude Code parou: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }
}
