import type { CodexOptions, ThreadOptions } from '@openai/codex-sdk';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isolatedEnv,
  startSignIn,
  type CommandRunner,
  type RunningCommand,
  type SignInFlow,
} from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import {
  JsonRpc,
  type JsonRpcId,
  type JsonRpcReply,
  type JsonRpcMessage,
} from '../../../../../shared/kernel/json-rpc';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type {
  Answer,
  Ask,
  Turn,
  TurnEvent,
  TurnOutcome,
} from '../../../../../shared/schemas/chat.schema';
import {
  codexCommandAskSchema,
  codexCompletedSchema,
  codexDeltaSchema,
  codexElicitationSchema,
  codexErrorSchema,
  codexFileAskSchema,
  codexInputAskSchema,
  codexItemNoticeSchema,
  codexItemSchema,
  codexMcpConfigSchema,
  codexMcpStatusSchema,
  codexAccountSchema,
  codexRateLimitsSchema,
  codexThreadSchema,
  codexTokensSchema,
  codexTurnSchema,
  type CodexCommand,
  type CodexItem,
  type CodexMcpCall,
  type CodexQuestions,
} from '../../../../../shared/schemas/codex.schema';
import type {
  AccountEnvironment,
  Question,
  Quota,
  SignInStatus,
} from '../../../../../shared/schemas/connection.schema';
import type { McpInventory, McpServer } from '../../../../../shared/schemas/mcp.schema';
import { CodexProvider } from '../codex.provider';

/** Quanto esperar cada resposta do app-server ao ler o uso e os MCPs, em milissegundos. */
const TIMEOUT = 20_000;
/** Roda `run` daqui a `ms` milissegundos (os timers da conversa com o app-server). */
const later = (ms: number, run: () => void): void => void setTimeout(run, ms);
/** O quanto do resultado de uma ferramenta vira resumo (a saída inteira vai para `outputs/`). */
const SUMMARY_LIMIT = 200;

/** A parte de uma thread do SDK que o adapter usa: um turno inteiro, em texto (a pergunta do teste). */
interface CodexThread {
  run(input: string): Promise<{ finalResponse: string }>;
}

/** A parte do `Codex` do SDK que o adapter usa: uma conversa nova, de uma pergunta. */
type CodexFactory = (options: CodexOptions) => {
  startThread(options?: ThreadOptions): CodexThread;
};

function clip(text: string): string {
  const line = text.trim().split('\n')[0] ?? '';
  return line.length > SUMMARY_LIMIT ? `${line.slice(0, SUMMARY_LIMIT)}…` : line;
}

/** Quem o Verbo ADE é, no `initialize` do app-server. */
const HELLO = {
  clientInfo: { name: 'verbo', title: 'Verbo ADE', version: '0.1.0' },
  capabilities: null,
};

/** Um servidor que o app-server não listou: um que não subiu. */
const UNLISTED = { status: 'failed', detail: 'O Codex não listou o servidor.', tools: [] } as const;

/** O item de uma notificação, se é um que vira evento. */
function itemOf(params: unknown): CodexItem | undefined {
  const notice = codexItemNoticeSchema.safeParse(params);
  const item = codexItemSchema.safeParse(notice.success ? notice.data.item : undefined);
  return item.success ? item.data : undefined;
}

/** Uma ferramenta que já começa e termina num evento só: a chamada e o resultado juntos. */
function instant(call: string, name: string, input: string, done: boolean): TurnEvent[] {
  return [
    { type: 'tool', call, name, input },
    { type: 'result', call, ok: done, summary: done ? 'ok' : 'falhou', output: '' },
  ];
}

/** O começo de um item: um comando ou uma ferramenta MCP abrem uma chamada. */
function startedEvents(item: CodexItem): TurnEvent[] {
  if (item.type === 'commandExecution')
    return [{ type: 'tool', call: item.id, name: 'command', input: item.text }];
  if (item.type !== 'mcpToolCall') return [];
  const input = JSON.stringify(item.arguments) ?? '';
  return [{ type: 'tool', call: item.id, name: `${item.server}.${item.tool}`, input }];
}

function commandResult(item: CodexCommand, streamed: string): TurnEvent {
  const output = item.aggregatedOutput ?? streamed;
  const code = item.exitCode ?? undefined;
  const done = item.status === 'completed' && (code ?? 0) === 0;
  const exit = code === undefined ? item.status : `exit ${code}`;
  return { type: 'result', call: item.id, ok: done, summary: clip(output) || exit, output };
}

function mcpResult(item: CodexMcpCall): TurnEvent {
  const output = item.error?.message ?? JSON.stringify(item.result?.content ?? []);
  const done = item.status === 'completed' && !item.error;
  return { type: 'result', call: item.id, ok: done, summary: clip(output), output };
}

/** O fim de um item: o texto, o raciocínio ou o resultado (`streamed`: a saída que veio aos poucos). */
function completedEvents(item: CodexItem, streamed: string): TurnEvent[] {
  switch (item.type) {
    case 'agentMessage':
      return [{ type: 'text', text: item.text }];
    case 'reasoning':
      return item.text ? [{ type: 'reasoning', text: item.text }] : [];
    case 'commandExecution':
      return [commandResult(item, streamed)];
    case 'mcpToolCall':
      return [mcpResult(item)];
    case 'fileChange':
      return instant(item.id, 'patch', item.summary, item.status === 'completed');
    case 'webSearch':
      return instant(item.id, 'web_search', item.query, true);
  }
}

type CodexRuntime = Extract<Turn['runtime'], { provider: 'codex' }>;

/** O que o chat escolheu, na thread: pasta, modelo, aprovações, sandbox, rede, busca e os MCPs. */
function threadParams(runtime: CodexRuntime, turn: Turn): Record<string, unknown> {
  const network =
    runtime.networkAccess === undefined
      ? {}
      : { sandbox_workspace_write: { network_access: runtime.networkAccess } };
  const search = runtime.webSearch === undefined ? {} : { web_search: runtime.webSearch };
  return {
    cwd: turn.cwd,
    model: runtime.model,
    // O "só quando falhar" do `exec` não existe no app-server: lá, ele pede quando precisa.
    approvalPolicy: runtime.approvalPolicy === 'on-failure' ? 'on-request' : runtime.approvalPolicy,
    sandbox: runtime.sandbox,
    config: { ...network, ...search, mcp_servers: codexMcpConfigSchema.parse(turn.mcp) },
    // O prompt do agente (ou o do líder, com o fluxo da sala), somado às instruções do Codex.
    ...(turn.instructions === undefined ? {} : { developerInstructions: turn.instructions }),
  };
}

/** Um pedido de permissão para o chat, com o porquê quando o Codex diz. */
function permission(tool: string, input: string, why: string | null | undefined): Ask {
  return why
    ? { kind: 'permission', tool, input, reason: why }
    : { kind: 'permission', tool, input };
}

/** O que a pessoa decidiu, numa permissão (uma resposta de perguntas não permite nada). */
function decided(answer: Answer): 'allow' | 'always' | 'deny' {
  return answer.kind === 'permission' ? answer.decision : 'deny';
}

/**
 * A decisão de um comando ou de uma edição: aceitar, aceitar na sessão (ou a regra que o Codex
 * propôs) ou recusar, entre as que ele oferece (sem poder recusar, cancela o turno).
 */
function decisionOf(
  answer: Answer,
  offered?: readonly unknown[] | null,
  amendment?: readonly string[] | null,
): unknown {
  const offers = (decision: string): boolean => !offered || offered.includes(decision);
  const choice = decided(answer);
  if (choice === 'allow') return 'accept';
  if (choice === 'always' && offers('acceptForSession')) return 'acceptForSession';
  if (choice === 'always' && amendment)
    return { acceptWithExecpolicyAmendment: { execpolicy_amendment: amendment } };
  if (choice === 'always') return 'accept';
  return offers('decline') ? 'decline' : 'cancel';
}

/** As respostas das perguntas, pelo id de cada uma (a pessoa responde pelo texto da pergunta). */
function answersOf(questions: CodexQuestions, answer: Answer) {
  const given = answer.kind === 'questions' ? answer.answers : {};
  return Object.fromEntries(
    questions.map((question) => [question.id, { answers: [given[question.question] ?? ''] }]),
  );
}

/** Um pedido do app-server que o chat responde: o que perguntar à pessoa e como devolver a resposta. */
interface Prompt {
  readonly ask: Ask;
  readonly reply: (answer: Answer) => unknown;
}

type Prompter = (params: unknown, changes: ReadonlyMap<string, string>) => Prompt | null;

/** Os pedidos do app-server que viram perguntas no chat, por método (`changes`: o resumo das edições). */
const PROMPTS: Readonly<Record<string, Prompter>> = {
  'item/commandExecution/requestApproval': (params) => {
    const asked = codexCommandAskSchema.safeParse(params);
    if (!asked.success) return null;
    const { data } = asked;
    return {
      ask: permission('command', data.text, data.reason),
      reply: (answer) => ({
        decision: decisionOf(answer, data.availableDecisions, data.proposedExecpolicyAmendment),
      }),
    };
  },
  'item/fileChange/requestApproval': (params, changes) => {
    const asked = codexFileAskSchema.safeParse(params);
    if (!asked.success) return null;
    const input = changes.get(asked.data.itemId) ?? asked.data.grantRoot ?? '';
    return {
      ask: permission('patch', input, asked.data.reason),
      reply: (answer) => ({ decision: decisionOf(answer) }),
    };
  },
  'mcpServer/elicitation/request': (params) => {
    const asked = codexElicitationSchema.safeParse(params);
    if (!asked.success) return null;
    const { serverName, message, mode } = asked.data;
    return {
      ask: permission(`mcp:${serverName}`, message, null),
      reply: (answer) => {
        if (decided(answer) === 'deny') return { action: 'decline' };
        return mode === 'url' ? { action: 'accept' } : { action: 'accept', content: {} };
      },
    };
  },
  'item/tool/requestUserInput': (params) => {
    const asked = codexInputAskSchema.safeParse(params);
    if (!asked.success || asked.data.questions.length === 0) return null;
    const { questions } = asked.data;
    const listed = questions.map((question) => ({
      question: question.question,
      header: question.header,
      options: question.options ?? [],
      multiSelect: false,
    }));
    return {
      ask: { kind: 'questions', questions: listed },
      reply: (answer) => ({ answers: answersOf(questions, answer) }),
    };
  },
};

/**
 * Um turno do chat no app-server: abre (ou retoma) a thread, manda a mensagem e traduz o que chega
 * em eventos do chat; os pedidos de aprovação viram perguntas à pessoa, e o turno espera a resposta.
 */
class Conversation {
  private readonly rpc: JsonRpc;
  private session: string | undefined;
  private turnId: string | undefined;
  private failed = false;
  private stopped = false;
  private ended = false;
  private usage: TurnEvent | undefined;
  /** O texto que chegou aos poucos de cada item (mensagem, raciocínio, saída de comando). */
  private readonly streamed = new Map<string, string>();
  /** O resumo de cada edição de arquivos, para o pedido de aprovação dela. */
  private readonly changes = new Map<string, string>();
  private finish: () => void = () => {};
  private readonly finished = new Promise<void>((resolve) => {
    this.finish = resolve;
  });

  constructor(
    server: RunningCommand,
    private readonly turn: Turn,
    private readonly emit: (event: TurnEvent) => void,
  ) {
    this.session = turn.session;
    this.rpc = new JsonRpc(server, (message) => this.received(message), later);
    void server.exit.then(() => this.finish());
  }

  /** O turno inteiro: como ele terminou, ou por que o Codex parou. */
  async execute(runtime: CodexRuntime): Promise<Result<TurnOutcome, AppError>> {
    this.turn.onStop(() => this.stop());
    const failure = await this.open(runtime);
    if (this.session && this.session !== this.turn.session) this.turn.onSession?.(this.session);
    if (!failure && !this.stopped) await this.finished;
    if (this.stopped) return ok({ session: this.session, ok: false });
    if (failure) return fail({ code: 'converse-failed', message: `O Codex parou: ${failure}` });
    if (!this.ended)
      return fail({ code: 'converse-failed', message: 'O Codex parou antes do fim do turno.' });
    if (this.usage) this.emit(this.usage);
    return ok({ session: this.session, ok: !this.failed });
  }

  /** Apresenta-se, abre a thread e começa o turno: o erro, se algum passo falhou. */
  private async open(runtime: CodexRuntime): Promise<string | undefined> {
    const hello = await this.rpc.handshake(HELLO);
    if (hello.error) return hello.error.message;
    const params = threadParams(runtime, this.turn);
    const thread = await (this.session === undefined
      ? this.rpc.request('thread/start', params)
      : this.rpc.request('thread/resume', { ...params, threadId: this.session }));
    const opened = codexThreadSchema.safeParse(thread.result);
    if (!opened.success) return thread.error?.message ?? 'a thread não abriu';
    this.session = opened.data.thread.id;
    const input = [
      { type: 'text', text: this.turn.prompt },
      ...this.turn.images.map((image) => ({ type: 'localImage', path: image.path })),
    ];
    const effort = runtime.reasoningEffort;
    const started = await this.rpc.request('turn/start', { threadId: this.session, input, effort });
    const begun = codexTurnSchema.safeParse(started.result);
    if (!begun.success) return started.error?.message ?? 'o turno não começou';
    this.turnId = begun.data.turn.id;
    if (this.stopped) this.interrupt();
    return undefined;
  }

  /** Interrompe o turno: pede ao Codex para parar e não espera mais nada. */
  private stop(): void {
    this.stopped = true;
    this.interrupt();
    this.finish();
  }

  private interrupt(): void {
    if (this.session === undefined || this.turnId === undefined) return;
    void this.rpc.request('turn/interrupt', { threadId: this.session, turnId: this.turnId });
  }

  private received(message: JsonRpcMessage): void {
    if (message.method === undefined) return;
    if (message.id === undefined) this.notices[message.method]?.(message.params);
    else void this.requested(message.id, message.method, message.params);
  }

  /** Um pedido do app-server: uma pergunta à pessoa, ou a recusa do que o chat não sabe responder. */
  private async requested(id: JsonRpcId, method: string, params: unknown): Promise<void> {
    const prompt = PROMPTS[method]?.(params, this.changes);
    if (!prompt) return this.rpc.refuse(id, `O Verbo ADE não atende ${method}.`);
    const answer = await this.turn.ask(prompt.ask);
    if (!this.stopped) this.rpc.answer(id, prompt.reply(answer));
  }

  /** Acumula o texto que chega aos poucos de um item: o texto até aqui. */
  private grow(params: unknown): string | undefined {
    const delta = codexDeltaSchema.safeParse(params);
    if (!delta.success) return undefined;
    const text = `${this.streamed.get(delta.data.itemId) ?? ''}${delta.data.delta}`;
    this.streamed.set(delta.data.itemId, text);
    return text;
  }

  private partial(kind: 'text' | 'reasoning', params: unknown): void {
    const text = this.grow(params);
    if (text !== undefined) this.emit({ type: 'partial', kind, text });
  }

  private readonly notices: Readonly<Record<string, (params: unknown) => void>> = {
    'item/started': (params) => {
      const item = itemOf(params);
      if (item?.type === 'fileChange') this.changes.set(item.id, item.summary);
      if (item) startedEvents(item).forEach(this.emit);
    },
    'item/completed': (params) => {
      const item = itemOf(params);
      if (item) completedEvents(item, this.streamed.get(item.id) ?? '').forEach(this.emit);
    },
    'item/agentMessage/delta': (params) => this.partial('text', params),
    'item/reasoning/textDelta': (params) => this.partial('reasoning', params),
    'item/reasoning/summaryTextDelta': (params) => this.partial('reasoning', params),
    'item/commandExecution/outputDelta': (params) => void this.grow(params),
    'thread/tokenUsage/updated': (params) => {
      const tokens = codexTokensSchema.safeParse(params);
      if (tokens.success) this.usage = tokens.data;
    },
    error: (params) => {
      const error = codexErrorSchema.safeParse(params);
      if (!error.success || error.data.willRetry) return;
      this.failed = true;
      this.emit({ type: 'error', message: error.data.error.message });
    },
    'turn/completed': (params) => {
      const completed = codexCompletedSchema.safeParse(params);
      const turn = completed.success ? completed.data.turn : { status: 'failed', error: null };
      if (turn.status === 'failed' && turn.error)
        this.emit({ type: 'error', message: turn.error.message });
      this.failed ||= turn.status !== 'completed';
      this.ended = true;
      this.finish();
    },
  };
}

export interface OpenaiSdkOptions {
  /** O ambiente do app: dele só passam as variáveis que não são do Codex (nem da OpenAI). */
  readonly baseEnv: Readonly<Record<string, string | undefined>>;
  readonly runner: CommandRunner;
  /** O SDK do Codex, para a pergunta do teste da conta. */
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

/**
 * O Codex, isolado por conta com `CODEX_HOME`: o chat, o uso e os MCPs pelo app-server (JSON-RPC),
 * o login e o estado pelo CLI, e a pergunta do teste pelo SDK oficial.
 */
export class OpenaiSdkAdapter extends CodexProvider {
  private readonly binary: string;

  constructor(private readonly options: OpenaiSdkOptions) {
    super();
    this.binary = options.binary ?? bundledBinary();
  }

  private environment(account: AccountEnvironment, key = false): Record<string, string> {
    const secret = key && account.apiKey !== undefined ? { CODEX_API_KEY: account.apiKey } : {};
    return isolatedEnv(this.options.baseEnv, ACCOUNT_VARIABLES, {
      CODEX_HOME: account.home,
      ...secret,
    });
  }

  /** O app-server do Codex na conta (com a API key dela, quando ela usa uma). */
  private appServer(account: AccountEnvironment): Result<RunningCommand, AppError> {
    return this.options.runner.start(this.binary, ['app-server'], this.environment(account, true));
  }

  /** A conta pelo app-server (`account/read`): se está conectada e, numa assinatura, o e-mail. */
  override async status(account: AccountEnvironment): Promise<Result<SignInStatus, AppError>> {
    if (account.apiKey !== undefined)
      return ok({ signedIn: true, detail: 'Conectada com uma API key (guardada criptografada).' });
    const reply = await this.read(account, 'account/read', {});
    if (!reply.ok) return reply;
    const read = codexAccountSchema.safeParse(reply.value.result);
    if (read.success) return ok(read.data);
    const why = reply.value.error?.message ?? 'resposta inesperada';
    return fail({ code: 'status-unavailable', message: `O Codex não disse a conta: ${why}` });
  }

  /** Uma pergunta ao app-server: apresenta-se, pergunta, e encerra. */
  private async read(
    account: AccountEnvironment,
    method: string,
    params: unknown,
  ): Promise<Result<JsonRpcReply, AppError>> {
    const started = this.appServer(account);
    if (!started.ok) return started;
    const rpc = new JsonRpc(started.value, () => {}, later);
    const hello = await rpc.handshake(HELLO, TIMEOUT);
    const reply = hello.error ? hello : await rpc.request(method, params, TIMEOUT);
    started.value.kill();
    return ok(reply);
  }

  /**
   * O uso do plano pelo app-server: apresenta-se, pede `account/rateLimits/read` e encerra. Uma
   * conta de API key não tem limite de plano.
   */
  override async usage(account: AccountEnvironment): Promise<Result<Quota, AppError>> {
    if (account.apiKey !== undefined)
      return ok({ status: 'ok', windows: [], detail: 'API key: sem limites de plano.' });
    const params = { excludeResetCreditDetails: true };
    const reply = await this.read(account, 'account/rateLimits/read', params);
    if (!reply.ok) return reply;
    const limits = codexRateLimitsSchema.safeParse(reply.value.result);
    if (limits.success) return ok(limits.data);
    const why = reply.value.error?.message ?? 'resposta inesperada';
    return fail({ code: 'usage-unavailable', message: `O Codex não deu o uso: ${why}` });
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
      const why = error instanceof Error ? error.message : String(error);
      return fail({ code: 'ask-failed', message: `O Codex não respondeu: ${why}` });
    }
  }

  override async converse(
    account: AccountEnvironment,
    turn: Turn,
    emit: (event: TurnEvent) => void,
  ): Promise<Result<TurnOutcome, AppError>> {
    const { runtime } = turn;
    const elsewhere = `Este chat roda no ${runtime.provider}, não no Codex.`;
    if (runtime.provider !== 'codex') return fail({ code: 'wrong-provider', message: elsewhere });
    const started = this.appServer(account);
    if (!started.ok)
      return fail({ code: 'converse-failed', message: `O Codex parou: ${started.error.message}` });
    try {
      return await new Conversation(started.value, turn, emit).execute(runtime);
    } finally {
      started.value.kill();
    }
  }

  /**
   * Os servidores MCP como o Codex os vê: uma thread efêmera com eles na configuração e a lista do
   * `mcpServerStatus/list` (só os pedidos, na ordem).
   */
  override async tools(
    account: AccountEnvironment,
    servers: readonly McpServer[],
  ): Promise<Result<McpInventory[], AppError>> {
    if (servers.length === 0) return ok([]);
    const started = this.appServer(account);
    if (!started.ok) return started;
    const rpc = new JsonRpc(started.value, () => {}, later);
    const listed = await this.listing(rpc, account, servers);
    started.value.kill();
    if (typeof listed === 'string')
      return fail({ code: 'tools-unavailable', message: `O Codex não listou os MCPs: ${listed}` });
    return ok(
      servers.map(({ name }) => listed.get(name) ?? { ...UNLISTED, server: name, tools: [] }),
    );
  }

  /** Os servidores listados, pelo nome (ou o erro do passo que falhou). */
  private async listing(
    rpc: JsonRpc,
    account: AccountEnvironment,
    servers: readonly McpServer[],
  ): Promise<ReadonlyMap<string, McpInventory> | string> {
    const hello = await rpc.handshake(HELLO, TIMEOUT);
    if (hello.error) return hello.error.message;
    const config = { mcp_servers: codexMcpConfigSchema.parse(servers) };
    const params = { cwd: account.home, ephemeral: true, config };
    const thread = await rpc.request('thread/start', params, TIMEOUT);
    const opened = codexThreadSchema.safeParse(thread.result);
    if (!opened.success) return thread.error?.message ?? 'a thread não abriu';
    const threadId = opened.data.thread.id;
    const status = await rpc.request('mcpServerStatus/list', { threadId }, TIMEOUT);
    const list = codexMcpStatusSchema.safeParse(status.result);
    if (!list.success) return status.error?.message ?? 'resposta inesperada';
    return new Map(list.data.data.map((server) => [server.server, server]));
  }
}
