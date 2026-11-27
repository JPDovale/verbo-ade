import type {
  CodexOptions,
  Input,
  ThreadEvent,
  ThreadItem,
  ThreadOptions,
  TurnOptions,
} from '@openai/codex-sdk';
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
import type { Turn, TurnEvent, TurnOutcome } from '../../../../../shared/schemas/chat.schema';
import type {
  AccountEnvironment,
  Question,
  SignInStatus,
} from '../../../../../shared/schemas/connection.schema';
import { CodexProvider } from '../codex.provider';

/** A parte de uma thread do SDK que o adapter usa: um turno inteiro, ou os eventos dele. */
interface CodexThread {
  run(input: string): Promise<{ finalResponse: string }>;
  runStreamed(input: Input, options?: TurnOptions): Promise<{ events: AsyncIterable<ThreadEvent> }>;
}

/** A parte do `Codex` do SDK que o adapter usa: uma conversa nova, ou uma que continua. */
type CodexFactory = (options: CodexOptions) => {
  startThread(options?: ThreadOptions): CodexThread;
  resumeThread(id: string, options?: ThreadOptions): CodexThread;
};

/** O quanto do resultado de uma ferramenta vira resumo (a saída inteira vai para `outputs/`). */
const SUMMARY_LIMIT = 200;

function clip(text: string): string {
  const line = text.trim().split('\n')[0] ?? '';
  return line.length > SUMMARY_LIMIT ? `${line.slice(0, SUMMARY_LIMIT)}…` : line;
}

function reason(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Uma ferramenta que já começa e termina num evento só: a chamada e o resultado juntos. */
function instant(call: string, name: string, input: string, done: boolean): TurnEvent[] {
  return [
    { type: 'tool', call, name, input },
    { type: 'result', call, ok: done, summary: done ? 'ok' : 'falhou', output: '' },
  ];
}

/** O começo de um item: um comando ou uma ferramenta MCP abrem uma chamada. */
function startedEvents(item: ThreadItem): TurnEvent[] {
  if (item.type === 'command_execution')
    return [{ type: 'tool', call: item.id, name: 'command', input: item.command }];
  if (item.type !== 'mcp_tool_call') return [];
  const input = JSON.stringify(item.arguments) ?? '';
  return [{ type: 'tool', call: item.id, name: `${item.server}.${item.tool}`, input }];
}

function commandResult(item: Extract<ThreadItem, { type: 'command_execution' }>): TurnEvent {
  const done = item.status === 'completed' && (item.exit_code ?? 0) === 0;
  const exit = item.exit_code === undefined ? item.status : `exit ${item.exit_code}`;
  const summary = clip(item.aggregated_output) || exit;
  return { type: 'result', call: item.id, ok: done, summary, output: item.aggregated_output };
}

function mcpResult(item: Extract<ThreadItem, { type: 'mcp_tool_call' }>): TurnEvent {
  const output = item.error?.message ?? JSON.stringify(item.result?.content ?? []);
  const done = item.status === 'completed' && item.error === undefined;
  return { type: 'result', call: item.id, ok: done, summary: clip(output), output };
}

/** O fim de um item: o texto, o raciocínio, o resultado de uma chamada ou um erro. */
function completedEvents(item: ThreadItem): TurnEvent[] {
  switch (item.type) {
    case 'agent_message':
      return [{ type: 'text', text: item.text }];
    case 'reasoning':
      return [{ type: 'reasoning', text: item.text }];
    case 'command_execution':
      return [commandResult(item)];
    case 'mcp_tool_call':
      return [mcpResult(item)];
    case 'file_change': {
      const changes = item.changes.map((change) => `${change.kind} ${change.path}`).join('\n');
      return instant(item.id, 'patch', changes, item.status === 'completed');
    }
    case 'web_search':
      return instant(item.id, 'web_search', item.query, true);
    case 'error':
      return [{ type: 'error', message: item.message }];
    default:
      return [];
  }
}

type CodexRuntime = Extract<Turn['runtime'], { provider: 'codex' }>;

/** O que o chat escolheu, nas opções da thread: modelo, esforço, aprovações, sandbox, rede e busca. */
function threadOptions(runtime: CodexRuntime, cwd: string): ThreadOptions {
  return {
    workingDirectory: cwd,
    skipGitRepoCheck: true,
    model: runtime.model,
    modelReasoningEffort: runtime.reasoningEffort,
    sandboxMode: runtime.sandbox,
    approvalPolicy: runtime.approvalPolicy,
    ...(runtime.networkAccess === undefined ? {} : { networkAccessEnabled: runtime.networkAccess }),
    ...(runtime.webSearch === undefined ? {} : { webSearchMode: runtime.webSearch }),
  };
}

/** O que um evento da thread vira no histórico, e se ele marca o turno como falho. */
function translate(event: ThreadEvent): { events: TurnEvent[]; failed: boolean } {
  if (event.type === 'item.started') return { events: startedEvents(event.item), failed: false };
  if (event.type === 'item.completed')
    return { events: completedEvents(event.item), failed: false };
  if (event.type === 'turn.failed')
    return { events: [{ type: 'error', message: event.error.message }], failed: true };
  if (event.type === 'error')
    return { events: [{ type: 'error', message: event.message }], failed: true };
  return { events: [], failed: false };
}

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
      return fail({ code: 'ask-failed', message: `O Codex não respondeu: ${reason(error)}` });
    }
  }

  override async converse(
    account: AccountEnvironment,
    turn: Turn,
    emit: (event: TurnEvent) => void,
  ): Promise<Result<TurnOutcome, AppError>> {
    const { runtime } = turn;
    if (runtime.provider !== 'codex')
      return fail({
        code: 'wrong-provider',
        message: `Este chat roda no ${runtime.provider}, não no Codex.`,
      });
    const key = account.apiKey === undefined ? {} : { apiKey: account.apiKey };
    const controller = new AbortController();
    turn.onStop(() => controller.abort());
    const options = threadOptions(runtime, turn.cwd);
    const input: Input = [
      { type: 'text', text: turn.prompt },
      ...turn.images.map((image) => ({ type: 'local_image' as const, path: image.path })),
    ];
    let session = turn.session;
    let failed = false;
    try {
      const codex = this.options.codex({
        codexPathOverride: this.binary,
        env: this.environment(account),
        ...key,
      });
      const thread =
        session === undefined ? codex.startThread(options) : codex.resumeThread(session, options);
      const { events } = await thread.runStreamed(input, { signal: controller.signal });
      for await (const event of events) {
        if (event.type === 'thread.started') session = event.thread_id;
        const translated = translate(event);
        translated.events.forEach(emit);
        failed ||= translated.failed;
      }
      return ok({ session, ok: !failed });
    } catch (error) {
      if (controller.signal.aborted) return ok({ session, ok: false });
      return fail({ code: 'converse-failed', message: `O Codex parou: ${reason(error)}` });
    }
  }
}
