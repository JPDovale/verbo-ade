import type { CodexOptions, ThreadOptions } from '@openai/codex-sdk';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import type { ZodType } from 'zod';
import {
  isolatedEnv,
  startSignIn,
  type CommandRunner,
  type RunningCommand,
  type SignInFlow,
} from '../../../../../shared/kernel/command';
import { unpacked } from '../../../../../shared/kernel/asar';
import type { AppError } from '../../../../../shared/kernel/error';
import {
  JsonRpc,
  type JsonRpcId,
  type JsonRpcReply,
  type JsonRpcMessage,
} from '../../../../../shared/kernel/json-rpc';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import {
  type AppTool,
  type SteerMessage,
  type Turn,
  type TurnEvent,
  type TurnImage,
  type TurnOutcome,
} from '../../../../../shared/schemas/chat.schema';
import {
  APP_SERVER,
  appToolsOf,
  commandHooksOf,
  codexCommandAskSchema,
  codexCompletedSchema,
  codexDeltaSchema,
  codexElicitationSchema,
  codexErrorSchema,
  codexFileAskSchema,
  codexHooksSchema,
  codexInputAskSchema,
  codexItemNoticeSchema,
  codexItemSchema,
  codexMcpConfigSchema,
  codexMcpStatusSchema,
  codexAccountSchema,
  codexRateLimitsSchema,
  codexThreadSchema,
  codexTokensSchema,
  codexPartsOf,
  codexTurnSchema,
  type CodexCommand,
  type CodexItem,
  type CodexMcpCall,
  type CodexPrompt,
} from '../../../../../shared/schemas/codex.schema';
import type {
  AccountEnvironment,
  Question,
  Quota,
  SignInStatus,
} from '../../../../../shared/schemas/connection.schema';
import type { HarnessDescriptor } from '../../../../../shared/schemas/harness.schema';
import type { McpInventory, McpServer } from '../../../../../shared/schemas/mcp.schema';
import type { Tokens } from '../../../../../shared/schemas/tokens.schema';
import { HarnessProvider, type HostSystem } from '../harness.provider';

/** Quanto esperar cada resposta do app-server ao ler o uso e os MCPs, em milissegundos. */
const TIMEOUT = 20_000;

const tokenBreakdown = z.object({
  inputTokens: z.number().int().nonnegative(),
  cachedInputTokens: z.number().int().nonnegative(),
  cacheWriteInputTokens: z.number().int().nonnegative().optional(),
  outputTokens: z.number().int().nonnegative(),
});
type TokenBreakdown = z.infer<typeof tokenBreakdown>;
const threadSpend = z.object({
  tokenUsage: z.object({ total: tokenBreakdown, last: tokenBreakdown }),
});

function spendDelta(total: TokenBreakdown, before: TokenBreakdown): TokenBreakdown {
  const cacheWrite = total.cacheWriteInputTokens;
  return {
    inputTokens: Math.max(0, total.inputTokens - before.inputTokens),
    cachedInputTokens: Math.max(0, total.cachedInputTokens - before.cachedInputTokens),
    outputTokens: Math.max(0, total.outputTokens - before.outputTokens),
    ...(cacheWrite === undefined
      ? {}
      : { cacheWriteInputTokens: Math.max(0, cacheWrite - (before.cacheWriteInputTokens ?? 0)) }),
  };
}
/** Roda `run` daqui a `ms` milissegundos (os timers da conversa com o app-server). */
const later = (ms: number, run: () => void): void => {
  setTimeout(run, ms);
};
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

/** Quem o Verbo ADE é, no `initialize`; a API experimental traz as ferramentas do app (`dynamicTools`). */
const HELLO = {
  clientInfo: { name: 'verbo', title: 'Verbo ADE', version: '0.1.0' },
  capabilities: { experimentalApi: true, requestAttestation: false },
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

/** Um bloco de texto do resultado de uma ferramenta MCP. */
const textBlock = z.object({ type: z.literal('text'), text: z.string() });

/** O que uma ferramenta MCP devolveu, em texto: os textos, e cada imagem como uma marca. */
function contentText(content: readonly unknown[]): string {
  return content
    .map((block) => {
      const text = textBlock.safeParse(block);
      if (text.success) return text.data.text;
      const kind = z.object({ type: z.string() }).safeParse(block);
      return kind.success && kind.data.type === 'image' ? '[imagem]' : JSON.stringify(block);
    })
    .join('\n');
}

function mcpResult(item: CodexMcpCall): TurnEvent {
  const output = item.error?.message ?? contentText(item.result?.content ?? []);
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

const EFFORTS = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max'] as const;
const APPROVALS = ['untrusted', 'on-failure', 'on-request', 'never'] as const;
const SANDBOXES = ['read-only', 'workspace-write', 'danger-full-access'] as const;
const SEARCHES = ['disabled', 'cached', 'live'] as const;

/** Uma escolha do Codex entre opções: a chave no runtime, o padrão e se o composer a oferece. */
function choice(key: string, options: readonly string[], fallback: string, composer = true) {
  return { key, kind: 'choice' as const, options: [...options], default: fallback, composer };
}

/** O que o Codex declara ao app: os modelos, o esforço de raciocínio, as aprovações e a sandbox. */
const DESCRIPTOR: HarnessDescriptor = {
  id: 'codex',
  label: 'Codex',
  models: [
    { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol' },
    { id: 'gpt-6.2-astra', name: 'GPT-6.2 Astra' },
    { id: 'gpt-6.1-terra', name: 'GPT-6.1 Terra' },
    { id: 'gpt-6-luna', name: 'GPT-6 Luna' },
  ],
  defaultModel: 'gpt-6.2-sol',
  effort: { key: 'reasoningEffort', options: [...EFFORTS], default: 'medium' },
  settings: [
    choice('approvalPolicy', APPROVALS, 'on-request'),
    choice('sandbox', SANDBOXES, 'workspace-write'),
    {
      key: 'networkAccess',
      kind: 'switch',
      options: ['off', 'on'],
      default: 'off',
      composer: false,
    },
    choice('webSearch', SEARCHES, 'disabled', false),
  ],
  shell: ['command'],
  crew: false,
  // Só leitura é planejar; aprovar antes é perguntar; sem aprovação, a sandbox diz o resto.
  autonomy: [
    {
      level: 'plan',
      settings: { approvalPolicy: 'never', sandbox: 'read-only' },
      match: { sandbox: ['read-only'] },
    },
    {
      level: 'ask',
      settings: { approvalPolicy: 'untrusted', sandbox: 'workspace-write' },
      match: { approvalPolicy: ['untrusted', 'on-failure', 'on-request'] },
    },
    {
      level: 'full',
      settings: { approvalPolicy: 'never', sandbox: 'danger-full-access' },
      match: { sandbox: ['danger-full-access'] },
    },
    {
      level: 'edits',
      settings: { approvalPolicy: 'on-request', sandbox: 'workspace-write' },
      match: {},
    },
    { level: 'auto', settings: { approvalPolicy: 'never', sandbox: 'workspace-write' } },
  ],
};

/** Como um chat roda no Codex: modelo, esforço de raciocínio, aprovações, sandbox, rede e busca na web. */
const codexRuntimeSchema = z.strictObject({
  provider: z.literal(DESCRIPTOR.id),
  model: z.string().min(1),
  reasoningEffort: z.enum(EFFORTS),
  approvalPolicy: z.enum(APPROVALS),
  sandbox: z.enum(SANDBOXES),
  /** Se os comandos da sandbox podem usar a rede (o `networkAccessEnabled`). */
  networkAccess: z.boolean().optional(),
  /** A busca na web: desligada, do cache ou ao vivo (o `webSearchMode`). */
  webSearch: z.enum(SEARCHES).optional(),
});

type CodexRuntime = z.infer<typeof codexRuntimeSchema>;

/**
 * As pastas do git que um commit escreve, quando a pasta é uma worktree ligada (o `.git` dela é um
 * arquivo que aponta para o diretório no repositório). O sandbox `workspace-write` do Codex deixa o
 * git somente leitura; só os objetos, as referências, os logs e o diretório da worktree são
 * liberados: os `hooks/` e o `config` continuam protegidos. Fora de uma worktree, nenhuma.
 */
function worktreeRoots(cwd: string): string[] {
  const link = join(cwd, '.git');
  if (!existsSync(link) || !statSync(link).isFile()) return [];
  const pointed = /^gitdir: (.+)$/m.exec(readFileSync(link, 'utf8'))?.[1];
  if (pointed === undefined) return [];
  const own = resolvePath(cwd, pointed);
  const shared = join(own, 'commondir');
  if (!existsSync(shared)) return [];
  const common = resolvePath(own, readFileSync(shared, 'utf8').trim());
  return [...['objects', 'refs', 'logs'].map((folder) => join(common, folder)), own];
}

/** O que o `workspace-write` ganha: a rede que o chat escolheu e o git da worktree em que trabalha. */
function workspaceWrite(runtime: CodexRuntime, cwd: string): Record<string, unknown> {
  const roots = runtime.sandbox === 'workspace-write' ? worktreeRoots(cwd) : [];
  const granted = {
    ...(runtime.networkAccess === undefined ? {} : { network_access: runtime.networkAccess }),
    ...(roots.length === 0 ? {} : { writable_roots: roots }),
  };
  return Object.keys(granted).length === 0 ? {} : { sandbox_workspace_write: granted };
}

/**
 * Os terminais em background próprios do Codex (o unified exec: um comando que passa do tempo segue
 * rodando numa sessão que o modelo consulta, e que morre com a thread) ficam desligados: os comandos
 * em background rodam pelo servidor do Verbo ADE (`background_start`), que sobrevive ao turno.
 */
const NO_BACKGROUND_TERMINALS = { unified_exec: false } as const;

/**
 * O que o chat escolheu, na thread: pasta, modelo, aprovações, sandbox, rede, busca e os MCPs; e os
 * terminais em background do Codex desligados.
 */
function threadParams(
  runtime: CodexRuntime,
  turn: Turn,
  exposure: Exposure | undefined,
  longWait: number,
): Result<Record<string, unknown>, AppError> {
  const search = runtime.webSearch === undefined ? {} : { web_search: runtime.webSearch };
  const mcp = codexMcpConfigSchema.safeParse(turn.mcp);
  if (!mcp.success)
    return fail({
      code: 'converse-failed',
      message: `Os MCPs do chat não servem ao Codex: ${z.prettifyError(mcp.error)}`,
    });
  return ok({
    cwd: turn.cwd,
    model: runtime.model,
    // O "só quando falhar" do `exec` não existe no app-server: lá, ele pede quando precisa.
    approvalPolicy: runtime.approvalPolicy === 'on-failure' ? 'on-request' : runtime.approvalPolicy,
    sandbox: runtime.sandbox,
    config: {
      ...workspaceWrite(runtime, turn.cwd),
      ...search,
      features: NO_BACKGROUND_TERMINALS,
      mcp_servers: {
        ...mcp.data,
        // As ferramentas do app rodam sem pedir, como no Claude Code (o turno já as escolheu).
        ...(exposure && {
          [APP_SERVER]: {
            url: exposure.url,
            tool_timeout_sec: longWait,
            default_tools_approval_mode: 'approve',
          },
        }),
      },
    },
    // O prompt do agente (ou o do líder, com o fluxo da sala), somado às instruções do Codex.
    ...(turn.instructions === undefined ? {} : { developerInstructions: turn.instructions }),
  });
}

/** Escreve os hooks da fila de comandos no `hooks.json` da conta, quando ele não é o de agora. */
function installHooks(file: string, longWait: number): Result<string, AppError> {
  const text = `${JSON.stringify(commandHooksOf(longWait), null, 2)}\n`;
  // Gravado num temporário novo e renomeado por cima: quem lê nunca vê a metade.
  const temporary = `${file}.${String(process.pid)}.tmp`;
  try {
    if (!existsSync(file) || readFileSync(file, 'utf8') !== text)
      writeFileSync(temporary, text, { flag: 'wx', flush: true });
    if (existsSync(temporary)) renameSync(temporary, file);
    return ok(file);
  } catch (error) {
    rmSync(temporary, { force: true });
    const why = error instanceof Error ? error.message : String(error);
    return fail({
      code: 'converse-failed',
      message: `Os hooks da fila de comandos não foram gravados: ${why}`,
    });
  }
}

/** Ferramentas do app expostas a um turno, num servidor MCP do Verbo. */
interface Exposure {
  readonly url: string;
  readonly close: () => void;
}

/** Como expor as ferramentas do app de um turno. */
type Expose = (tools: readonly AppTool[]) => Promise<Result<Exposure, AppError>>;

/** Os pedidos do app-server que viram perguntas no chat, por método. */
const PROMPTS: Readonly<Record<string, ZodType<CodexPrompt, unknown>>> = {
  'item/commandExecution/requestApproval': codexCommandAskSchema,
  'item/fileChange/requestApproval': codexFileAskSchema,
  'mcpServer/elicitation/request': codexElicitationSchema,
  'item/tool/requestUserInput': codexInputAskSchema,
};

/** Quanto a mensagem do meio do turno espera o Codex dizer que a recebeu (em ms). */
const STEER_WAIT = 30_000;

/** O que a pessoa manda ao Codex: o texto e as imagens (pelo caminho delas). */
function inputOf(text: string, images: readonly TurnImage[]): Record<string, unknown>[] {
  return [
    { type: 'text', text },
    ...images.map((image) => ({ type: 'localImage', path: image.path })),
  ];
}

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
  private priorSpend: TokenBreakdown | undefined;
  private spent: Tokens | undefined;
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
    /** Como expor as ferramentas do app e o `hooks.json` da conta, com os hooks da fila de comandos. */
    private readonly setup: {
      readonly expose: Expose | undefined;
      readonly hooksFile: string;
      /** Quanto uma ferramenta do app ou a vez na fila de comandos segura o turno (em segundos). */
      readonly longWait: number;
    },
  ) {
    this.session = turn.session;
    this.rpc = new JsonRpc(server, (message) => this.received(message), later);
    const finish = (): void => this.finish();
    void server.exit.then(finish, finish);
  }

  /** O turno inteiro: como ele terminou, ou por que o Codex parou. */
  async execute(runtime: CodexRuntime): Promise<Result<TurnOutcome, AppError>> {
    this.turn.onStop(() => this.stop());
    this.turn.onSteer?.((message) => this.steer(message));
    const tools = appToolsOf(this.turn);
    const exposed =
      tools.length > 0 && this.setup.expose ? await this.setup.expose(tools) : undefined;
    if (exposed && !exposed.ok)
      return fail({ code: 'converse-failed', message: exposed.error.message });
    try {
      return await this.run(runtime, exposed?.value);
    } finally {
      exposed?.value.close();
    }
  }

  /** O turno com as ferramentas do app (se houver) no servidor MCP do Verbo. */
  private async run(
    runtime: CodexRuntime,
    exposure: Exposure | undefined,
  ): Promise<Result<TurnOutcome, AppError>> {
    const failure = await this.open(runtime, exposure);
    if (this.session && this.session !== this.turn.session) this.turn.onSession?.(this.session);
    if (!failure && !this.stopped) await this.finished;
    this.reportSpend();
    if (this.stopped) return ok({ session: this.session, ok: false });
    if (failure) return fail({ code: 'converse-failed', message: `O Codex parou: ${failure}` });
    if (!this.ended)
      return fail({ code: 'converse-failed', message: 'O Codex parou antes do fim do turno.' });
    if (this.usage) this.emit(this.estimated(this.usage));
    return ok({ session: this.session, ok: !this.failed });
  }

  /**
   * A leitura do fim do turno com as partes estimadas (o Codex só dá o total): o prompt de sistema,
   * as ferramentas do app e as mensagens.
   */
  private estimated(usage: TurnEvent): TurnEvent {
    if (usage.type !== 'usage' || usage.parts !== undefined) return usage;
    const loaded = { instructions: this.turn.instructions, tools: appToolsOf(this.turn) };
    return { ...usage, parts: codexPartsOf(usage.used, loaded) };
  }

  /** Apresenta-se, abre a thread e começa o turno: o erro, se algum passo falhou. */
  private async open(
    runtime: CodexRuntime,
    exposure: Exposure | undefined,
  ): Promise<string | undefined> {
    const hello = await this.rpc.handshake(HELLO);
    if (hello.error) return hello.error.message;
    await this.trust();
    const built = threadParams(runtime, this.turn, exposure, this.setup.longWait);
    if (!built.ok) return built.error.message;
    const problem = await this.thread(built.value);
    if (problem !== undefined) return problem;
    const input = inputOf(this.turn.prompt, this.turn.images);
    const effort = runtime.reasoningEffort;
    const started = await this.rpc.request('turn/start', { threadId: this.session, input, effort });
    const begun = codexTurnSchema.safeParse(started.result);
    if (!begun.success) return started.error?.message ?? 'o turno não começou';
    this.turnId = begun.data.turn.id;
    if (this.stopped) this.interrupt();
    return undefined;
  }

  /** Abre a thread (ou retoma a da sessão) e guarda o id dela; o motivo, quando ela não abre. */
  private async thread(params: Record<string, unknown>): Promise<string | undefined> {
    const thread = await (this.session === undefined
      ? this.rpc.request('thread/start', params)
      : this.rpc.request('thread/resume', { ...params, threadId: this.session }));
    const opened = codexThreadSchema.safeParse(thread.result);
    if (!opened.success) return thread.error?.message ?? 'a thread não abriu';
    this.session = opened.data.thread.id;
    return undefined;
  }

  /**
   * Os hooks da fila de comandos só rodam com a confiança gravada: o Verbo os escreveu, então grava
   * a confiança no hash de agora (uma vez por mudança do `hooks.json`).
   */
  private async trust(): Promise<void> {
    if (this.turn.commands === undefined) return;
    const listed = await this.rpc.request('hooks/list', { cwds: [this.turn.cwd] });
    const hooks = codexHooksSchema.safeParse(listed.result);
    if (!hooks.success) return;
    const pending = hooks.data.data
      .flatMap((entry) => entry.hooks)
      .filter((hook) => hook.sourcePath === this.setup.hooksFile && hook.trustStatus !== 'trusted');
    for (const hook of pending)
      await this.rpc.request('config/value/write', {
        keyPath: `hooks.state.${JSON.stringify(hook.key)}.trusted_hash`,
        value: hook.currentHash,
        mergeStrategy: 'upsert',
      });
  }

  /**
   * Leva ao turno do Codex a mensagem que a pessoa mandou no meio dele (`turn/steer`): só depois que
   * ele começou e antes de terminar.
   */
  private async steer(message: SteerMessage): Promise<Result<true, AppError>> {
    if (this.session === undefined || this.turnId === undefined || this.ended || this.stopped)
      return fail({
        code: 'not-steerable',
        message: 'O turno do Codex ainda não começou ou já terminou.',
      });
    const steered = await this.rpc.request(
      'turn/steer',
      {
        threadId: this.session,
        input: inputOf(message.text, message.images),
        expectedTurnId: this.turnId,
      },
      STEER_WAIT,
    );
    if (steered.error)
      return fail({ code: 'not-steerable', message: `O Codex recusou: ${steered.error.message}` });
    return ok(true);
  }

  /** Interrompe o turno: pede ao Codex para parar e não espera mais nada. */
  private stop(): void {
    this.stopped = true;
    this.interrupt();
    this.finish();
  }

  private interrupt(): void {
    if (this.session === undefined || this.turnId === undefined) return;
    // Um pedido de parar que não chega ainda deixa o turno terminado do lado do Verbo.
    void this.rpc
      .request('turn/interrupt', { threadId: this.session, turnId: this.turnId })
      .catch(() => this.finish());
  }

  private received(message: JsonRpcMessage): void {
    if (message.method === undefined) return;
    if (message.id === undefined) this.notices[message.method]?.(message.params);
    else {
      const { id, method } = message;
      // Um pedido que o Verbo não conseguiu atender é recusado, para o Codex não esperar para sempre.
      void this.requested(id, method, message.params).catch(() =>
        this.rpc.refuse(id, `O Verbo ADE falhou ao atender ${method}.`),
      );
    }
  }

  /** Um pedido do app-server: uma pergunta à pessoa, ou a recusa do que o chat não sabe responder. */
  private async requested(id: JsonRpcId, method: string, params: unknown): Promise<void> {
    const parsed = PROMPTS[method]?.safeParse(params);
    if (!parsed?.success) return this.rpc.refuse(id, `O Verbo ADE não atende ${method}.`);
    const prompt = parsed.data;
    // As ferramentas do próprio Verbo (a `delegate`, os testes) não pedem licença à pessoa.
    if (prompt.ask.kind === 'permission' && prompt.ask.tool === `mcp:${APP_SERVER}`)
      return this.rpc.answer(id, prompt.reply({ kind: 'permission', decision: 'allow' }));
    const change = prompt.item === undefined ? undefined : this.changes.get(prompt.item);
    const ask =
      prompt.ask.kind === 'permission' && change ? { ...prompt.ask, input: change } : prompt.ask;
    const answer = await this.turn.ask(ask);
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

  private countSpend(params: unknown): void {
    const spend = threadSpend.safeParse(params);
    if (!spend.success) return;
    const { total, last } = spend.data.tokenUsage;
    this.priorSpend ??= spendDelta(total, last);
    const used = spendDelta(total, this.priorSpend);
    this.spent = {
      input: {
        total: used.inputTokens,
        cacheRead: used.cachedInputTokens,
        cacheWrite: used.cacheWriteInputTokens ?? null,
      },
      output: used.outputTokens,
    };
  }

  private reportSpend(): void {
    if (this.spent) this.turn.onTokens?.(this.spent);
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
    'item/commandExecution/outputDelta': (params) => {
      this.grow(params);
    },
    'thread/tokenUsage/updated': (params) => {
      const tokens = codexTokensSchema.safeParse(params);
      if (tokens.success) this.usage = tokens.data;
      this.countSpend(params);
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

/**
 * O binário do Codex: o dado, ou o que vem com o `@openai/codex` do SDK para o sistema em que o
 * servidor roda (que a montagem lê).
 */
type Executable = { readonly binary: string } | { readonly system: HostSystem };

export type OpenaiSdkOptions = Executable & {
  /** O ambiente do app: dele só passam as variáveis que não são do Codex (nem da OpenAI). */
  readonly baseEnv: Readonly<Record<string, string | undefined>>;
  readonly runner: CommandRunner;
  /** O SDK do Codex, para a pergunta do teste da conta. */
  readonly codex: CodexFactory;
  /**
   * Expõe as ferramentas do app de um turno num servidor MCP do Verbo (o endereço dele e como
   * tirá-las): é por ele que o Codex as recebe, numa thread nova ou retomada.
   */
  readonly expose?: Expose;
  /** Quanto uma ferramenta do app ou a vez na fila de comandos pode segurar o turno (em ms). */
  readonly longWait: number;
  /**
   * Se a interface que o servidor atende é de outra máquina (o servidor sem interface): o navegador
   * dela não alcança o `localhost` daqui, e o login é por dispositivo (`codex login --device-auth`).
   */
  readonly remote?: boolean;
};

const ACCOUNT_VARIABLES = /^(?:OPENAI_|CODEX_)/;

/** Quanto esperar o código de uso único do login por dispositivo aparecer, em milissegundos. */
const DEVICE_CODE_WAIT = 30_000;

/**
 * O código de uso único do `codex login --device-auth` (o 0.172.0 mostra `6YYM-NTJZ1`): grupos de
 * letras maiúsculas e dígitos separados por hífen, sozinho na linha dele.
 */
const DEVICE_CODE = /(?<=^[ \t]*)[A-Z0-9]{4,}(?:-[A-Z0-9]{4,})+(?=[ \t]*$)/m;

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
function bundledBinary(system: HostSystem): Result<string, AppError> {
  const platform = `${system.platform}-${system.arch}`;
  const target = TARGETS[platform];
  const missing = { code: 'codex-missing', message: `O Codex não tem binário para ${platform}.` };
  if (!target) return fail(missing);
  try {
    const sdk = fileURLToPath(import.meta.resolve('@openai/codex-sdk'));
    const codex = createRequire(sdk).resolve('@openai/codex/package.json');
    const manifest = createRequire(codex).resolve(`@openai/codex-${platform}/package.json`);
    return ok(
      unpacked(join(dirname(manifest), 'vendor', target, 'bin', `codex${system.executable}`)),
    );
  } catch {
    return fail(missing);
  }
}

/**
 * O Codex, isolado por conta com `CODEX_HOME`: o chat, o uso e os MCPs pelo app-server (JSON-RPC),
 * o login e o estado pelo CLI, e a pergunta do teste pelo SDK oficial.
 */
export class OpenaiSdkAdapter extends HarnessProvider {
  readonly descriptor = DESCRIPTOR;

  /** O binário do Codex, ou por que este sistema não tem um (cada operação devolve o motivo). */
  private readonly binary: Result<string, AppError>;

  constructor(private readonly options: OpenaiSdkOptions) {
    super();
    this.binary = 'binary' in options ? ok(options.binary) : bundledBinary(options.system);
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
    if (!this.binary.ok) return this.binary;
    return this.options.runner.start(
      this.binary.value,
      ['app-server'],
      this.environment(account, true),
    );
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

  /**
   * O login pelo CLI: o navegador volta sozinho ao `localhost`; para uma interface de outra máquina,
   * por dispositivo, com o código de uso único que o CLI mostra (no prazo, ou o CLI é encerrado).
   */
  override async login(account: AccountEnvironment): Promise<Result<SignInFlow, AppError>> {
    if (!this.binary.ok) return this.binary;
    const login = { env: this.environment(account), apiKey: account.apiKey, needsCode: false };
    if (this.options.remote !== true)
      return startSignIn(this.options.runner, { ...login, command: [this.binary.value, 'login'] });
    const deadline = Promise.withResolvers<void>();
    const timer = setTimeout(deadline.resolve, DEVICE_CODE_WAIT);
    const command = [this.binary.value, 'login', '--device-auth'] as const;
    const userCode = { pattern: DEVICE_CODE, deadline: deadline.promise };
    const flow = await startSignIn(this.options.runner, { ...login, command, userCode });
    clearTimeout(timer);
    return flow;
  }

  override async ask(
    account: AccountEnvironment,
    question: Question,
  ): Promise<Result<string, AppError>> {
    const key = account.apiKey === undefined ? {} : { apiKey: account.apiKey };
    if (!this.binary.ok) return this.binary;
    const codex = this.options.codex({
      codexPathOverride: this.binary.value,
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
    const elsewhere = `Este chat roda no ${turn.runtime.provider}, não no Codex.`;
    if (turn.runtime.provider !== DESCRIPTOR.id)
      return fail({ code: 'wrong-provider', message: elsewhere });
    const parsed = codexRuntimeSchema.safeParse(turn.runtime);
    if (!parsed.success)
      return fail({
        code: 'runtime-invalid',
        message: `O runtime deste chat não serve ao Codex: ${z.prettifyError(parsed.error)}`,
      });
    const runtime = parsed.data;
    const hooksFile = join(account.home, 'hooks.json');
    const longWait = Math.ceil(this.options.longWait / 1000);
    const installed = turn.commands ? installHooks(hooksFile, longWait) : ok(hooksFile);
    if (!installed.ok) return installed;
    const started = this.appServer(account);
    if (!started.ok)
      return fail({ code: 'converse-failed', message: `O Codex parou: ${started.error.message}` });
    try {
      const conversation = new Conversation(started.value, turn, emit, {
        expose: this.options.expose,
        hooksFile,
        longWait,
      });
      return await conversation.execute(runtime);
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
    const mcp = codexMcpConfigSchema.safeParse(servers);
    if (!mcp.success) return z.prettifyError(mcp.error);
    const config = { mcp_servers: mcp.data };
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
