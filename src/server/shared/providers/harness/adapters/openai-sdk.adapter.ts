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
import type { AppError } from '../../../../../shared/kernel/error';
import {
  JsonRpc,
  type JsonRpcId,
  type JsonRpcReply,
  type JsonRpcMessage,
} from '../../../../../shared/kernel/json-rpc';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import {
  delegateCallSchema,
  type AppTool,
  type Turn,
  type TurnEvent,
  type TurnOutcome,
} from '../../../../../shared/schemas/chat.schema';
import {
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
  codexTurnSchema,
  type CodexCommand,
  type CodexItem,
  type CodexMcpCall,
  type CodexPrompt,
} from '../../../../../shared/schemas/codex.schema';
import type { CommandGate } from '../../../../../shared/schemas/command.schema';
import type {
  AccountEnvironment,
  Question,
  Quota,
  SignInStatus,
} from '../../../../../shared/schemas/connection.schema';
import type { HarnessDescriptor } from '../../../../../shared/schemas/harness.schema';
import type { McpInventory, McpServer } from '../../../../../shared/schemas/mcp.schema';
import type { Tokens } from '../../../../../shared/schemas/metrics.schema';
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

/** Quem o Verbo ADE é, no `initialize`; a API experimental traz as ferramentas do app (`dynamicTools`). */
const HELLO = {
  clientInfo: { name: 'verbo', title: 'Verbo ADE', version: '0.1.0' },
  capabilities: { experimentalApi: true, requestAttestation: false },
};

/** A ferramenta do app que passa tarefas aos agentes (o Codex a chama por `item/tool/call`). */
const DELEGATE = 'delegate';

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
function choice(
  key: string,
  options: readonly string[],
  fallback: string,
  composer = true,
): HarnessDescriptor['settings'][number] {
  return { key, kind: 'choice', options: [...options], default: fallback, composer };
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

/** O que o chat escolheu, na thread: pasta, modelo, aprovações, sandbox, rede, busca e os MCPs. */
function threadParams(
  runtime: CodexRuntime,
  turn: Turn,
  exposure?: Exposure,
): Record<string, unknown> {
  const search = runtime.webSearch === undefined ? {} : { web_search: runtime.webSearch };
  return {
    cwd: turn.cwd,
    model: runtime.model,
    // O "só quando falhar" do `exec` não existe no app-server: lá, ele pede quando precisa.
    approvalPolicy: runtime.approvalPolicy === 'on-failure' ? 'on-request' : runtime.approvalPolicy,
    sandbox: runtime.sandbox,
    config: {
      ...workspaceWrite(runtime, turn.cwd),
      ...search,
      mcp_servers: {
        ...codexMcpConfigSchema.parse(turn.mcp),
        // As ferramentas do app rodam sem pedir, como no Claude Code (o turno já as escolheu).
        ...(exposure && {
          [APP_SERVER]: {
            url: exposure.url,
            tool_timeout_sec: APP_TOOL_TIMEOUT,
            default_tools_approval_mode: 'approve',
          },
        }),
      },
    },
    // O prompt do agente (ou o do líder, com o fluxo da sala), somado às instruções do Codex.
    ...(turn.instructions === undefined ? {} : { developerInstructions: turn.instructions }),
  };
}

/** O nome do servidor MCP do Verbo na thread (as ferramentas aparecem como `verbo.<nome>`). */
const APP_SERVER = 'verbo';

/** As ferramentas escondidas que os hooks do Codex chamam no servidor MCP do Verbo (o modelo não as vê). */
const COMMAND_BEFORE = 'command_before';
const COMMAND_AFTER = 'command_after';

const beforeSchema = z.strictObject({ id: z.string(), command: z.string(), cwd: z.string() });
const afterSchema = z.strictObject({ id: z.string() });

/** Um campo do evento do hook, que o Codex põe no lugar na entrada da ferramenta. */
const field = (name: string): string => `\${${name}}`;

/**
 * Os hooks do Codex que passam o Bash pela fila de comandos do turno: antes de rodar, a ferramenta
 * escondida segura o comando até a vez dele; no fim (o do processo, mesmo quando o Codex devolve o
 * controle ao modelo antes), ele sai da fila. Ficam no `hooks.json` da pasta da conta.
 */
const COMMAND_HOOKS = {
  hooks: {
    PreToolUse: [
      {
        matcher: '^Bash$',
        hooks: [
          {
            type: 'mcp_tool',
            server: APP_SERVER,
            tool: COMMAND_BEFORE,
            input: {
              id: field('tool_use_id'),
              command: field('tool_input.command'),
              cwd: field('cwd'),
            },
            timeout: 86_400,
          },
        ],
      },
    ],
    PostToolUse: [
      {
        matcher: '^Bash$',
        hooks: [
          {
            type: 'mcp_tool',
            server: APP_SERVER,
            tool: COMMAND_AFTER,
            input: { id: field('tool_use_id') },
          },
        ],
      },
    ],
  },
};

/** As ferramentas da fila de comandos, para os hooks: entrar na fila e sair dela. */
function commandTools(gate: CommandGate | undefined): AppTool[] {
  if (gate === undefined) return [];
  return [
    {
      name: COMMAND_BEFORE,
      description: 'Espera a vez do comando na fila de comandos do projeto.',
      input: beforeSchema,
      hidden: true,
      start: async (entry) => {
        await gate.before(beforeSchema.parse(entry));
        return '{}';
      },
    },
    {
      name: COMMAND_AFTER,
      description: 'Tira o comando da fila de comandos do projeto.',
      input: afterSchema,
      hidden: true,
      start: (entry) => {
        gate.after(afterSchema.parse(entry).id);
        return Promise.resolve('{}');
      },
    },
  ];
}

/** As ferramentas do app no turno: a `delegate` (se o chat delega), como as outras, e as outras. */
function appToolsOf({
  calls,
  tools = [],
  commands,
}: Pick<Turn, 'calls' | 'tools' | 'commands'>): AppTool[] {
  const delegate: AppTool[] = calls
    ? [
        {
          name: DELEGATE,
          description: calls.description,
          input: delegateCallSchema,
          start: (entry) => calls.start(delegateCallSchema.parse(entry)),
        },
      ]
    : [];
  return [...delegate, ...tools, ...commandTools(commands)];
}

/** Escreve os hooks da fila de comandos no `hooks.json` da conta, quando ele não é o de agora. */
function installHooks(file: string): Result<string, AppError> {
  const text = `${JSON.stringify(COMMAND_HOOKS, null, 2)}\n`;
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

/** Uma ferramenta do app pode segurar a resposta por horas (os testes): o limite do Codex sobe junto. */
const APP_TOOL_TIMEOUT = 86_400;

/** Os pedidos do app-server que viram perguntas no chat, por método. */
const PROMPTS: Readonly<Record<string, ZodType<CodexPrompt, unknown>>> = {
  'item/commandExecution/requestApproval': codexCommandAskSchema,
  'item/fileChange/requestApproval': codexFileAskSchema,
  'mcpServer/elicitation/request': codexElicitationSchema,
  'item/tool/requestUserInput': codexInputAskSchema,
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
    private readonly setup: { readonly expose: Expose | undefined; readonly hooksFile: string },
  ) {
    this.session = turn.session;
    this.rpc = new JsonRpc(server, (message) => this.received(message), later);
    void server.exit.then(() => this.finish());
  }

  /** O turno inteiro: como ele terminou, ou por que o Codex parou. */
  async execute(runtime: CodexRuntime): Promise<Result<TurnOutcome, AppError>> {
    this.turn.onStop(() => this.stop());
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
    if (this.usage) this.emit(this.usage);
    return ok({ session: this.session, ok: !this.failed });
  }

  /** Apresenta-se, abre a thread e começa o turno: o erro, se algum passo falhou. */
  private async open(
    runtime: CodexRuntime,
    exposure: Exposure | undefined,
  ): Promise<string | undefined> {
    const hello = await this.rpc.handshake(HELLO);
    if (hello.error) return hello.error.message;
    await this.trust();
    const params = threadParams(runtime, this.turn, exposure);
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
    'item/commandExecution/outputDelta': (params) => void this.grow(params),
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
};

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
function bundledBinary(system: HostSystem): string {
  const platform = `${system.platform}-${system.arch}`;
  const target = TARGETS[platform];
  if (!target) throw new Error(`O Codex não tem binário para ${platform}.`);
  const sdk = fileURLToPath(import.meta.resolve('@openai/codex-sdk'));
  const codex = createRequire(sdk).resolve('@openai/codex/package.json');
  const manifest = createRequire(codex).resolve(`@openai/codex-${platform}/package.json`);
  return join(dirname(manifest), 'vendor', target, 'bin', `codex${system.executable}`);
}

/**
 * O Codex, isolado por conta com `CODEX_HOME`: o chat, o uso e os MCPs pelo app-server (JSON-RPC),
 * o login e o estado pelo CLI, e a pergunta do teste pelo SDK oficial.
 */
export class OpenaiSdkAdapter extends HarnessProvider {
  readonly descriptor = DESCRIPTOR;

  private readonly binary: string;

  constructor(private readonly options: OpenaiSdkOptions) {
    super();
    this.binary = 'binary' in options ? options.binary : bundledBinary(options.system);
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
    const installed = turn.commands ? installHooks(hooksFile) : ok(hooksFile);
    if (!installed.ok) return installed;
    const started = this.appServer(account);
    if (!started.ok)
      return fail({ code: 'converse-failed', message: `O Codex parou: ${started.error.message}` });
    try {
      const conversation = new Conversation(started.value, turn, emit, {
        expose: this.options.expose,
        hooksFile,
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
