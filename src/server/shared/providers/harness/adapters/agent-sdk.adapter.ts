import {
  createSdkMcpServer,
  tool as sdkTool,
  type HookCallback,
  type HookCallbackMatcher,
  type McpServerStatus,
  type Options,
  type PermissionResult,
  type PermissionUpdate,
  type Query,
  type SDKMessage,
  type SDKUserMessage,
} from '@anthropic-ai/claude-agent-sdk';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  isolatedEnv,
  startSignIn,
  type CommandRunner,
  type SignInFlow,
} from '../../../../../shared/kernel/command';
import { unpacked } from '../../../../../shared/kernel/asar';
import type { AppError } from '../../../../../shared/kernel/error';
import { Inbox } from '../../../../../shared/kernel/inbox';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import {
  delegateCallSchema,
  type Answer,
  type Ask,
  type MediaType,
  type SteerMessage,
  type ToolAnswer,
  type Turn,
  type TurnImage,
  type TurnEvent,
  type TurnOutcome,
} from '../../../../../shared/schemas/chat.schema';
import type { CommandGate } from '../../../../../shared/schemas/command.schema';
import type {
  AccountEnvironment,
  Question,
  Quota,
  SignInStatus,
} from '../../../../../shared/schemas/connection.schema';
import {
  CLAUDE_EFFORTS,
  CLAUDE_PERMISSION_MODES,
  CLAUDE_RULED_TOOLS,
  claudeContextSchema,
  claudeModelsOf,
  claudeQuestionsSchema,
  claudeSpendAdded,
  claudeUsageSchema,
} from '../../../../../shared/schemas/claude.schema';
import type {
  HarnessDescriptor,
  HarnessModels,
} from '../../../../../shared/schemas/harness.schema';
import type { McpInventory, McpServer } from '../../../../../shared/schemas/mcp.schema';
import type { Tokens } from '../../../../../shared/schemas/tokens.schema';
import { HarnessProvider, type HostSystem } from '../harness.provider';

/** O método do `Query` que lê o uso do plano (experimental no SDK: pode faltar). */
const READ_USAGE = 'usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET';

/**
 * O `query` do Claude Agent SDK: uma pergunta em texto, ou as mensagens de um chat; a sessão pode
 * ler o uso do plano, o estado dos servidores MCP e o uso da janela de contexto.
 */
type ClaudeQuery = (params: {
  prompt: string | AsyncIterable<SDKUserMessage>;
  options?: Options;
}) => AsyncIterable<SDKMessage> &
  Partial<Pick<Query, typeof READ_USAGE | 'mcpServerStatus' | 'supportedModels'>> & {
    /** O `/context` da sessão (conferido antes de usar: a forma muda entre versões do CLI). */
    getContextUsage?: (options: { detail: 'summary' }) => Promise<unknown>;
  };

/** Quanto esperar o Claude Code dizer o uso da janela de contexto no fim de um turno. */
const CONTEXT_TIMEOUT = 10_000;

/** Quanto esperar o Claude Code responder o uso, em milissegundos. */
const USAGE_TIMEOUT = 20_000;
/** Quanto esperar os servidores MCP conectarem para listar as ferramentas, em milissegundos. */
const TOOLS_TIMEOUT = 20_000;
/** De quanto em quanto tempo perguntar de novo pelos servidores MCP que ainda conectam. */
const TOOLS_POLL = 250;

/** A promessa, ou a falha "sem resposta a tempo" depois de `limit` milissegundos. */
async function within<T>(promise: Promise<T>, limit: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('sem resposta a tempo')), limit);
  });
  try {
    return await Promise.race([promise, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** Uma conversa que não manda nada: só deixa a sessão aberta até ser encerrada. */
async function* idle(signal: AbortSignal): AsyncIterable<SDKUserMessage> {
  await new Promise<void>((resolve) => {
    if (signal.aborted) resolve();
    signal.addEventListener('abort', () => resolve());
  });
  yield* [];
}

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

/**
 * O fim do turno do chat no último resultado: o uso da janela e o erro dele, se houve. Se deu certo.
 */
async function closing(
  session: ReturnType<ClaudeQuery>,
  arrival: Arrival,
  message: Extract<SDKMessage, { type: 'result' }>,
  emit: (event: TurnEvent) => void,
): Promise<boolean> {
  const usage = await windowOf(session, arrival.usage(message));
  if (usage) emit(usage);
  const failure = ending(message);
  if (failure) emit(failure);
  return failure === undefined;
}

/** O runtime do turno, se é do Claude Code e serve a ele. */
function runtimeOf(turn: Turn): Result<ClaudeRuntime, AppError> {
  if (turn.runtime.provider !== DESCRIPTOR.id)
    return fail({
      code: 'wrong-provider',
      message: `Este chat roda no ${turn.runtime.provider}, não no Claude Code.`,
    });
  const parsed = claudeRuntimeSchema.safeParse(turn.runtime);
  if (parsed.success) return ok(parsed.data);
  return fail({
    code: 'runtime-invalid',
    message: `O runtime deste chat não serve ao Claude Code: ${z.prettifyError(parsed.error)}`,
  });
}

/** Uma mensagem da pessoa ao Claude Code: as imagens e o texto. */
function userMessage(text: string, images: readonly TurnImage[]): SDKUserMessage {
  const pictures = images.map((image) => ({
    type: 'image' as const,
    source: { type: 'base64' as const, media_type: image.mediaType, data: image.data },
  }));
  return {
    type: 'user',
    message: { role: 'user', content: [...pictures, { type: 'text', text }] },
    parent_tool_use_id: null,
  };
}

/** Por que o Claude Code não recebe mais mensagens neste turno: ele já está terminando. */
const ENDING = { code: 'turn-ending', message: 'O turno já estava terminando.' };

/**
 * As mensagens que a pessoa manda no meio do turno: entram na entrada com a prioridade `next` (o
 * Claude Code as encaixa entre um passo e outro, sem interromper) e contam como lidas quando uma
 * resposta diz que as consumiu (`user_message_uuids`). Uma que chegou tarde demais para o turno em
 * que foi mandada vira um turno seguinte do Claude Code, que o turno do chat também espera.
 */
class Steering {
  /** As não lidas, pelo uuid: em que resultado do Claude Code (quantos já tinham saído) elas entraram. */
  private readonly unread = new Map<string, number>();
  private results = 0;
  private closing = false;

  constructor(private readonly inbox: Inbox<SDKUserMessage>) {}

  steer({ text, images }: SteerMessage): Result<true, AppError> {
    if (this.closing) return fail(ENDING);
    const uuid = randomUUID();
    const message = { ...userMessage(text, images), uuid, priority: 'next' as const };
    if (!this.inbox.push(message)) return fail(ENDING);
    this.unread.set(uuid, this.results);
    return ok(true);
  }

  /** Anota as mensagens que a resposta diz ter consumido. */
  observe(message: SDKMessage): void {
    const consumed = 'user_message_uuids' in message ? message.user_message_uuids : undefined;
    consumed?.forEach((uuid) => this.unread.delete(uuid));
  }

  /**
   * Um resultado do Claude Code: se o turno do chat termina nele. Não termina quando uma mensagem
   * mandada desde o resultado anterior ainda não foi lida (ela vira o turno seguinte).
   */
  ended(): boolean {
    const waiting = [...this.unread.values()].some((at) => at === this.results);
    this.results += 1;
    this.closing = !waiting;
    return this.closing;
  }
}

/**
 * O uso da janela de contexto por partes (o `/context`), lido da sessão no fim do turno; sem ele (um
 * Claude Code que não o diz, ou que não respondeu a tempo), o que a última resposta contou.
 */
async function windowOf(
  session: ReturnType<ClaudeQuery>,
  counted: TurnEvent | undefined,
): Promise<TurnEvent | undefined> {
  const read = session.getContextUsage;
  if (!read) return counted;
  try {
    const report = await within(read.call(session, { detail: 'summary' }), CONTEXT_TIMEOUT);
    const parsed = claudeContextSchema.safeParse(report);
    return parsed.success ? { type: 'usage', ...parsed.data } : counted;
  } catch {
    return counted;
  }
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

type StreamEvent = Extract<SDKMessage, { type: 'stream_event' }>['event'];

/** O pedaço de texto (ou de raciocínio) que um evento do stream traz, se traz. */
function deltaOf(event: StreamEvent): { kind: 'text' | 'reasoning'; text: string } | undefined {
  if (event.type !== 'content_block_delta') return undefined;
  if (event.delta.type === 'text_delta') return { kind: 'text', text: event.delta.text };
  if (event.delta.type === 'thinking_delta')
    return { kind: 'reasoning', text: event.delta.thinking };
  return undefined;
}

/**
 * Quanto o total da janela tem de mudar, em tokens, para valer uma leitura nova no meio do turno (cada
 * leitura vai para o histórico e para o `chat.md`).
 */
const LIVE_STEP = 2000;

/**
 * O texto que está chegando: junta os pedaços do bloco aberto e recomeça a cada bloco novo, e conta
 * quanto da janela de contexto a última chamada ao modelo ocupou.
 */
class Arrival {
  private kind: 'text' | 'reasoning' = 'text';
  private text = '';
  private used: number | undefined;
  /** O total da última leitura do meio do turno. */
  private shown: number | undefined;

  /**
   * O que a mensagem traz de novo: o texto do bloco até aqui e, quando o total da janela andou o
   * bastante, a leitura dele no meio do turno.
   */
  observe(message: SDKMessage): TurnEvent[] {
    const live = this.live(message);
    const partial = this.partial(message);
    return [...(partial ? [partial] : []), ...(live ? [live] : [])];
  }

  /** A leitura do meio do turno: o total da resposta que chegou, se andou desde a última. */
  private live(message: SDKMessage): TurnEvent | undefined {
    const used = this.count(message);
    if (used === undefined) return undefined;
    if (this.shown !== undefined && Math.abs(used - this.shown) < LIVE_STEP) return undefined;
    this.shown = used;
    return { type: 'usage', used, live: true };
  }

  /** O texto inteiro do bloco até aqui, se o evento trouxe um pedaço. */
  private partial(message: SDKMessage): TurnEvent | undefined {
    if (message.type !== 'stream_event' || message.parent_tool_use_id !== null) return undefined;
    if (message.event.type === 'content_block_start') this.text = '';
    const delta = deltaOf(message.event);
    if (!delta) return undefined;
    if (delta.kind !== this.kind) this.text = '';
    this.kind = delta.kind;
    this.text += delta.text;
    return { type: 'partial', kind: this.kind, text: this.text };
  }

  /**
   * Anota os tokens de uma resposta do modelo (a entrada inteira, com o cache, e a saída) e os
   * devolve; outra mensagem, nada.
   */
  private count(message: SDKMessage): number | undefined {
    if (message.type !== 'assistant' || message.parent_tool_use_id !== null) return undefined;
    const usage = message.message.usage;
    this.used =
      usage.input_tokens +
      (usage.cache_creation_input_tokens ?? 0) +
      (usage.cache_read_input_tokens ?? 0) +
      usage.output_tokens;
    return this.used;
  }

  /** O uso da janela no fim do turno, com o tamanho dela que o SDK informa (o maior entre os modelos). */
  usage(message: Extract<SDKMessage, { type: 'result' }>): TurnEvent | undefined {
    if (this.used === undefined) return undefined;
    const windows = Object.values(message.modelUsage).map((model) => model.contextWindow);
    const limit = Math.max(0, ...windows);
    return limit > 0
      ? { type: 'usage', used: this.used, limit }
      : { type: 'usage', used: this.used };
  }
}

/**
 * O que o Claude Code declara ao app: os modelos, o esforço, o modo de permissão e as ferramentas.
 * Os modelos daqui só valem até o Claude Code listar os dele (`models`).
 */
const DESCRIPTOR: HarnessDescriptor = {
  id: 'claude-code',
  label: 'Claude Code',
  models: [
    { id: 'claude-opus-5-6', name: 'Opus 5.6' },
    { id: 'claude-opus-5-5', name: 'Opus 5.5' },
    { id: 'claude-fable-5-2', name: 'Fable 5.2' },
    { id: 'claude-sonnet-5-6', name: 'Sonnet 5.6' },
    { id: 'claude-sonnet-5-5', name: 'Sonnet 5.5' },
    { id: 'claude-haiku-5-5', name: 'Haiku 5.5' },
  ],
  defaultModel: 'claude-opus-5-5',
  effort: { key: 'effort', options: [...CLAUDE_EFFORTS], default: 'medium' },
  settings: [
    {
      key: 'permissionMode',
      kind: 'choice',
      options: [...CLAUDE_PERMISSION_MODES],
      default: 'default',
      composer: true,
    },
  ],
  rules: { allow: 'allowedTools', deny: 'disallowedTools', tools: [...CLAUDE_RULED_TOOLS] },
  shell: ['Bash'],
  crew: true,
  autonomy: [
    { level: 'full', settings: { permissionMode: 'bypassPermissions' } },
    { level: 'plan', settings: { permissionMode: 'plan' } },
    { level: 'auto', settings: { permissionMode: 'auto' } },
    { level: 'auto', settings: { permissionMode: 'dontAsk' } },
    { level: 'edits', settings: { permissionMode: 'acceptEdits' } },
    { level: 'ask', settings: { permissionMode: 'default' } },
  ],
};

/** Como um chat roda no Claude Code: modelo, esforço e o que ele pode fazer sem perguntar. */
const claudeRuntimeSchema = z.strictObject({
  provider: z.literal(DESCRIPTOR.id),
  model: z.string().min(1),
  effort: z.enum(CLAUDE_EFFORTS),
  permissionMode: z.enum(CLAUDE_PERMISSION_MODES),
  allowedTools: z.array(z.string().min(1)).default([]),
  disallowedTools: z.array(z.string().min(1)).default([]),
});

type ClaudeRuntime = z.infer<typeof claudeRuntimeSchema>;

/**
 * O consumo do turno do chat até este resultado (somado ao dos resultados anteriores, quando uma
 * mensagem do meio virou um turno seguinte do Claude Code), avisado ao turno.
 */
function recordSpend(
  turn: Turn,
  message: Extract<SDKMessage, { type: 'result' }>,
  before: Tokens | undefined,
): Tokens | undefined {
  if (!message.usage) return before;
  const { input_tokens, output_tokens } = message.usage;
  const cacheRead = message.usage.cache_read_input_tokens ?? 0;
  const cacheWrite = message.usage.cache_creation_input_tokens ?? 0;
  const total = input_tokens + cacheRead + cacheWrite;
  const spent = claudeSpendAdded(before, {
    input: { total, cacheRead, cacheWrite },
    output: output_tokens,
  });
  turn.onTokens?.(spent);
  return spent;
}

/** A sessão depois de uma mensagem do SDK: a nova é avisada ao turno assim que aparece. */
function follow(turn: Turn, current: string | undefined, seen?: string): string | undefined {
  const known = seen || current;
  if (known !== undefined && known !== current) turn.onSession?.(known);
  return known;
}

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

/**
 * Os subagentes próprios do Claude Code (a ferramenta `Agent`, antes `Task`) vivem no processo do
 * turno: os que rodam em segundo plano somem quando o turno acaba, sem ninguém saber. Ficam de fora,
 * menos para o líder de uma sala, que chama os agentes dela por eles; os subagentes do Verbo ADE
 * (a `run_subagents`) rodam no servidor. Com eles sai o `TaskStop`, que para os shells que o Claude
 * Code deixa em background (o `Bash` com `run_in_background`, recusado nos hooks do Bash; a saída
 * deles se lê do arquivo, com o `Read`): os comandos em background rodam pelo servidor
 * (`background_start`), e o líder de uma sala o mantém para os agentes dele.
 */
const NATIVE_SUBAGENTS = ['Agent', 'Task', 'TaskStop'];

/** O que o turno não usa: o que o chat recusou e, fora de uma sala, os subagentes próprios. */
function refused(runtime: ClaudeRuntime, turn: Turn): string[] {
  const leads = (turn.crew?.length ?? 0) > 0;
  return [...runtime.disallowedTools, ...(leads ? [] : NATIVE_SUBAGENTS)];
}

/** O fim do turno: se deu certo e, se não, o porquê. */
function ending(message: Extract<SDKMessage, { type: 'result' }>): TurnEvent | undefined {
  if (message.subtype === 'success')
    return message.is_error ? { type: 'error', message: message.result } : undefined;
  return { type: 'error', message: message.errors.join('; ') || message.subtype };
}

type McpConfig = NonNullable<Options['mcpServers']>[string];

/** Um servidor MCP da conta na forma do SDK: um processo local ou um endereço HTTP. */
function mcpConfigOf(server: McpServer): McpConfig {
  if (server.transport === 'http')
    return { type: 'http', url: server.url, headers: { ...server.headers } };
  return { type: 'stdio', command: server.command, args: [...server.args], env: { ...server.env } };
}

/** Os servidores MCP nas opções do SDK, pelo nome (sem servidores, nada). */
function mcpOptions(servers: readonly McpServer[]): Options {
  if (servers.length === 0) return {};
  return {
    mcpServers: Object.fromEntries(servers.map((server) => [server.name, mcpConfigOf(server)])),
  };
}

/** O estado de um servidor MCP no Verbo ADE (um servidor desligado não conectou). */
function inventoryOf(status: McpServerStatus): McpInventory {
  const tools = (status.tools ?? []).map(({ name, description }) =>
    description === undefined ? { name } : { name, description },
  );
  const { name: server, status: state, error: detail } = status;
  if (state === 'disabled')
    return { server, status: 'failed', detail: 'Desligado no Claude Code.', tools };
  return detail === undefined
    ? { server, status: state, tools }
    : { server, status: state, detail, tools };
}

/** Pergunta pelos servidores até nenhum estar conectando, ou o tempo acabar. */
async function settled(read: () => Promise<McpServerStatus[]>): Promise<McpServerStatus[]> {
  const deadline = Date.now() + TOOLS_TIMEOUT;
  let statuses = await within(read(), TOOLS_TIMEOUT);
  while (statuses.some((status) => status.status === 'pending') && Date.now() < deadline) {
    await pause(TOOLS_POLL);
    statuses = await within(read(), Math.max(1, deadline - Date.now()));
  }
  return statuses;
}

/** O servidor do app no turno e a ferramenta dele, que delega tarefas aos agentes. */
const APP_SERVER = 'verbo';
const DELEGATE = 'delegate';

/** A resposta de uma ferramenta do app no formato do MCP: o texto e, se veio, a imagem. */
function contentOf(answer: ToolAnswer) {
  if (typeof answer === 'string') return { content: [{ type: 'text' as const, text: answer }] };
  const { text, image } = answer;
  return {
    content: [
      { type: 'text' as const, text },
      { type: 'image' as const, data: image.data, mimeType: image.mediaType },
    ],
  };
}

/**
 * O que o turno leva além do runtime: as instruções (somadas ao prompt do Claude Code), os agentes
 * que o líder de uma sala chama, os MCPs, a ferramenta `delegate` (sem pedir), que passa tarefas
 * aos agentes, e as outras ferramentas do app (os testes), também sem pedir.
 */
function turnOptions(turn: Turn, allowed: readonly string[], longWait: number): Options {
  const { instructions, crew, calls } = turn;
  const call =
    calls &&
    sdkTool(DELEGATE, calls.description, delegateCallSchema.shape, async (input) => ({
      content: [{ type: 'text' as const, text: await calls.start(input) }],
    }));
  const extra = (turn.tools ?? []).map((tool) =>
    sdkTool(tool.name, tool.description, tool.input.shape, async (input) =>
      contentOf(await tool.start(input)),
    ),
  );
  const tools = [...(call ? [call] : []), ...extra];
  const app = tools.length > 0 && {
    [APP_SERVER]: createSdkMcpServer({
      name: APP_SERVER,
      tools,
      // Sempre à vista (nunca atrás da busca de ferramentas) e sem cortar uma espera longa (os testes).
      alwaysLoad: true,
      timeout: longWait,
    }),
  };
  const servers = { ...mcpOptions(turn.mcp).mcpServers, ...app };
  return {
    ...(Object.keys(servers).length === 0 ? {} : { mcpServers: servers }),
    ...(instructions && {
      systemPrompt: { type: 'preset', preset: 'claude_code', append: instructions },
    }),
    ...(crew && { agents: Object.fromEntries(crew.map(({ name, ...agent }) => [name, agent])) }),
    allowedTools: [
      ...allowed,
      ...(call ? [`mcp__${APP_SERVER}__${DELEGATE}`] : []),
      ...(turn.tools ?? []).map((tool) => `mcp__${APP_SERVER}__${tool.name}`),
    ],
  };
}

/** O texto do comando de uma chamada da ferramenta Bash e se ela pede para rodar em background. */
const bashSchema = z.object({ command: z.string(), run_in_background: z.boolean().optional() });

/** O que o hook diz ao SDK: siga (a fila só atrasa o comando, não o recusa). */
const GO_ON = { continue: true } as const;

/**
 * O que o modelo ouve ao pedir um Bash em background (recusado: `block` é o `deny` do PreToolUse): o
 * caminho do Verbo ADE, que sobrevive ao turno.
 */
const NO_BACKGROUND_BASH =
  'O Bash em background está desligado no Verbo ADE: ele morreria com o turno. Para um comando que segue rodando (um dev server, um watcher, um build longo), use a ferramenta background_start do servidor verbo, e leia e pare com background_output e background_stop. Sem ela nesta conversa, rode o comando sem run_in_background.';

/** Um hook só para o Bash, com tempo (o de uma espera longa, em segundos) para esperar a vez na fila. */
function onBash(hook: HookCallback, longWait: number): HookCallbackMatcher[] {
  return [{ matcher: 'Bash', hooks: [hook], timeout: Math.ceil(longWait / 1000) }];
}

/**
 * Os hooks do Bash no SDK: um Bash em background é recusado (os comandos em background rodam pelo
 * servidor, com a `background_start`) e, com a fila de comandos do turno, o Bash espera a vez antes de
 * rodar (o hook segura a chamada) e sai da fila quando termina, bem ou mal. Vale também para os
 * subagentes do turno; o `Agent` não passa por aqui.
 */
function commandHooks(gate: CommandGate | undefined, longWait: number): Pick<Options, 'hooks'> {
  const before: HookCallback = async (input, id) => {
    const bash = bashSchema.safeParse('tool_input' in input ? input.tool_input : undefined);
    if (bash.success && bash.data.run_in_background === true)
      return { decision: 'block', reason: NO_BACKGROUND_BASH };
    if (bash.success && id !== undefined)
      await gate?.before({ id, command: bash.data.command, cwd: input.cwd });
    return GO_ON;
  };
  const after: HookCallback = (_input, id) => {
    if (id !== undefined) gate?.after(id);
    return Promise.resolve(GO_ON);
  };
  return {
    hooks: {
      PreToolUse: onBash(before, longWait),
      PostToolUse: onBash(after, longWait),
      PostToolUseFailure: onBash(after, longWait),
    },
  };
}

type Permit = NonNullable<Options['canUseTool']>;
type Input = Record<string, unknown>;
/** Pergunta à pessoa e espera; se o SDK desistir do pedido antes, a negativa. */
type Answering = (ask: Ask) => Promise<Answer>;

const DENIED: PermissionResult = { behavior: 'deny', message: 'A pessoa negou.' };

/** A negativa, quando o SDK desiste do pedido (o turno parou): nenhum pedido fica esperando. */
function untilAborted(signal: AbortSignal): Promise<Answer> {
  return new Promise((resolve) => {
    const deny = (): void => resolve({ kind: 'permission', decision: 'deny' });
    if (signal.aborted) deny();
    signal.addEventListener('abort', deny, { once: true });
  });
}

/** O que a resposta da pessoa vira para o SDK: permitir (de vez, neste chat) ou negar. */
function verdictOf(answer: Answer, input: Input, updates?: PermissionUpdate[]): PermissionResult {
  if (answer.kind !== 'permission' || answer.decision === 'deny') return DENIED;
  if (answer.decision === 'always' && updates)
    return { behavior: 'allow', updatedInput: input, updatedPermissions: updates };
  return { behavior: 'allow', updatedInput: input };
}

/** As perguntas do assistente para a pessoa; as respostas voltam na entrada da ferramenta. */
async function questioning(answering: Answering, input: Input): Promise<PermissionResult> {
  const parsed = claudeQuestionsSchema.safeParse(input);
  if (!parsed.success)
    return { behavior: 'deny', message: 'O Verbo ADE não entendeu as perguntas do Claude Code.' };
  const answer = await answering({ kind: 'questions', questions: parsed.data.questions });
  if (answer.kind !== 'questions') return DENIED;
  return { behavior: 'allow', updatedInput: { ...input, answers: answer.answers } };
}

/** A ferramenta com que o Claude Code pede para sair do modo plano. */
const LEAVE_PLAN = 'ExitPlanMode';

/** O que uma tarefa delegada ouve ao pedir a aprovação de um plano. */
const NO_PLANS: PermissionResult = {
  behavior: 'deny',
  message:
    'Esta é uma tarefa delegada: ninguém aprova planos aqui. Não chame ExitPlanMode de novo; responda com o resultado no texto final.',
};

/**
 * Cada pedido de permissão do Claude Code vira um pedido à pessoa, e o turno espera a resposta. Duas
 * exceções não param ninguém: as ferramentas do app rodam (o turno já as escolheu, mesmo no modo
 * plano) e, numa tarefa delegada, o plano é recusado na hora.
 */
function permitting(ask: Turn['ask'], delegated: boolean, gate?: CommandGate): Permit {
  return async (tool, input, { signal, suggestions, decisionReason, description, toolUseID }) => {
    if (tool.startsWith(`mcp__${APP_SERVER}__`)) return { behavior: 'allow', updatedInput: input };
    if (tool === LEAVE_PLAN && delegated) return NO_PLANS;
    const answering: Answering = (request) => Promise.race([ask(request), untilAborted(signal)]);
    if (tool === 'AskUserQuestion') return questioning(answering, input);
    const reason = decisionReason ?? description;
    const detail = reason ? { reason } : {};
    const answer = await answering({
      kind: 'permission',
      tool,
      input: describeInput(input),
      ...detail,
    });
    const verdict = verdictOf(answer, input, suggestions);
    // Um comando negado não roda: a vez que ele já tinha na fila passa adiante.
    if (verdict.behavior === 'deny') gate?.after(toolUseID);
    return verdict;
  };
}

/**
 * O binário do Claude Code: o dado, ou o que vem com o Agent SDK para o sistema em que o servidor
 * roda (que a montagem lê).
 */
type Executable = { readonly binary: string } | { readonly system: HostSystem };

export type AgentSdkOptions = Executable & {
  /** O ambiente do app: dele só passam as variáveis que não são do Claude (nem do Anthropic). */
  readonly baseEnv: Readonly<Record<string, string | undefined>>;
  readonly runner: CommandRunner;
  readonly query: ClaudeQuery;
  /** Quanto uma ferramenta do app ou a vez na fila de comandos pode segurar o turno (em ms). */
  readonly longWait: number;
};

/** As variáveis que mudam de conta (credencial, pasta, endpoint): nunca vazam do app para a conta. */
const ACCOUNT_VARIABLES = /^(?:ANTHROPIC_|CLAUDE_)/;

const TOOLS_FAILED = 'O Claude Code não listou os MCPs: ';

const MODELS_FAILED = 'O Claude Code não listou os modelos: ';

const API_KEY_DETAIL = 'Conectada com uma API key (guardada criptografada).';

/** O binário nativo do pacote de plataforma do Agent SDK (`claude-agent-sdk-<os>-<arch>`). */
function bundledBinary(system: HostSystem): string {
  const sdk = fileURLToPath(import.meta.resolve('@anthropic-ai/claude-agent-sdk'));
  const platform = `@anthropic-ai/claude-agent-sdk-${system.platform}-${system.arch}`;
  const manifest = createRequire(sdk).resolve(`${platform}/package.json`);
  return unpacked(join(dirname(manifest), `claude${system.executable}`));
}

interface AuthStatus {
  readonly loggedIn?: unknown;
  readonly authMethod?: unknown;
  readonly email?: unknown;
}

/** O Claude Code do Agent SDK, isolado por conta com `CLAUDE_CONFIG_DIR`. */
export class AgentSdkAdapter extends HarnessProvider {
  private readonly binary: string;

  /** Os modelos que o Claude Code listou por último (nenhum, antes de perguntar). */
  private listed: HarnessModels | undefined;

  get descriptor(): HarnessDescriptor {
    return this.listed === undefined ? DESCRIPTOR : { ...DESCRIPTOR, ...this.listed };
  }

  constructor(private readonly options: AgentSdkOptions) {
    super();
    this.binary = 'binary' in options ? options.binary : bundledBinary(options.system);
  }

  private environment(account: AccountEnvironment): Record<string, string> {
    const key = account.apiKey === undefined ? {} : { ANTHROPIC_API_KEY: account.apiKey };
    return isolatedEnv(this.options.baseEnv, ACCOUNT_VARIABLES, {
      CLAUDE_CONFIG_DIR: account.home,
      ...key,
    });
  }

  /** Uma sessão que não manda mensagem nenhuma, aberta na pasta da conta até `controller` abortar. */
  private quiet(
    account: AccountEnvironment,
    controller: AbortController,
    extra: Options = {},
  ): ReturnType<ClaudeQuery> {
    return this.options.query({
      prompt: idle(controller.signal),
      options: {
        cwd: account.home,
        env: this.environment(account),
        pathToClaudeCodeExecutable: this.binary,
        settingSources: [],
        abortController: controller,
        ...extra,
      },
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
      if (status.loggedIn !== true)
        return ok({ signedIn: false, detail: 'Não conectada: faça o login.' });
      const email = typeof status.email === 'string' ? { email: status.email } : {};
      return ok({ signedIn: true, detail: `Conectada (${String(status.authMethod)}).`, ...email });
    } catch {
      return fail({
        code: 'unexpected-output',
        message: `O Claude Code respondeu algo inesperado: ${output.value.stderr || output.value.stdout}`,
      });
    }
  }

  /**
   * O uso do plano (as janelas de 5 horas, semanal e por modelo) pela sessão do SDK, sem mandar
   * mensagem nenhuma. Uma conta de API key não tem limite de plano.
   */
  override async usage(account: AccountEnvironment): Promise<Result<Quota, AppError>> {
    if (account.apiKey !== undefined)
      return ok({ status: 'ok', windows: [], detail: 'API key: sem limites de plano.' });
    const controller = new AbortController();
    const session = this.quiet(account, controller);
    try {
      const read = session[READ_USAGE];
      if (!read)
        return fail({ code: 'usage-unavailable', message: 'Este Claude Code não dá o uso.' });
      const report = await within(read.call(session, { skipBehaviors: true }), USAGE_TIMEOUT);
      return ok(claudeUsageSchema.parse(report));
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return fail({ code: 'usage-unavailable', message: `O Claude Code não deu o uso: ${reason}` });
    } finally {
      controller.abort();
    }
  }

  /** Os modelos que este Claude Code oferece à conta, numa sessão que não manda nada. */
  override async models(account: AccountEnvironment): Promise<Result<HarnessModels, AppError>> {
    const controller = new AbortController();
    const session = this.quiet(account, controller);
    try {
      const rows = await within(session.supportedModels?.() ?? Promise.resolve([]), USAGE_TIMEOUT);
      const models = claudeModelsOf(rows, DESCRIPTOR.defaultModel);
      if (!models) return fail({ code: 'models-unavailable', message: MODELS_FAILED + 'nenhum.' });
      this.listed = models;
      return ok(models);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return fail({ code: 'models-unavailable', message: MODELS_FAILED + reason });
    } finally {
      controller.abort();
    }
  }

  /**
   * Os servidores MCP dados, numa sessão que não manda nada: espera cada um conectar (ou falhar) e
   * lê as ferramentas. Sem servidores, nem abre o Claude Code.
   */
  override async tools(
    account: AccountEnvironment,
    servers: readonly McpServer[],
  ): Promise<Result<McpInventory[], AppError>> {
    if (servers.length === 0) return ok([]);
    const controller = new AbortController();
    const session = this.quiet(account, controller, mcpOptions(servers));
    try {
      const read = session.mcpServerStatus;
      if (!read) return fail({ code: 'tools-unavailable', message: TOOLS_FAILED + 'sem estado.' });
      const names = new Set(servers.map((server) => server.name));
      const statuses = await settled(() => read.call(session));
      return ok(statuses.filter((status) => names.has(status.name)).map(inventoryOf));
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return fail({ code: 'tools-unavailable', message: TOOLS_FAILED + reason });
    } finally {
      controller.abort();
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
    const chosen = runtimeOf(turn);
    if (!chosen.ok) return chosen;
    const runtime = chosen.value;
    const controller = new AbortController();
    turn.onStop(() => controller.abort());
    const options: Options = {
      ...chatOptions(runtime, turn.session),
      ...turnOptions(turn, runtime.allowedTools, this.options.longWait),
      disallowedTools: refused(runtime, turn),
      canUseTool: permitting(turn.ask, turn.delegated === true, turn.commands),
      ...commandHooks(turn.commands, this.options.longWait),
      cwd: turn.cwd,
      env: this.environment(account),
      pathToClaudeCodeExecutable: this.binary,
      settingSources: [],
      abortController: controller,
      includePartialMessages: true,
    };
    let session = turn.session;
    let spent: Tokens | undefined;
    const arrival = new Arrival();
    const inbox = new Inbox(userMessage(turn.prompt, turn.images));
    const steering = new Steering(inbox);
    turn.onSteer?.((message) => Promise.resolve(steering.steer(message)));
    try {
      const messages = this.options.query({ prompt: inbox.items(), options });
      for await (const message of messages) {
        session = follow(turn, session, message.session_id);
        steering.observe(message);
        [...arrival.observe(message), ...eventsOf(message)].forEach(emit);
        if (message.type !== 'result') continue;
        spent = recordSpend(turn, message, spent);
        const failure = ending(message);
        if (steering.ended())
          return ok({ session, ok: await closing(messages, arrival, message, emit) });
        if (failure) emit(failure);
      }
      return ok({ session, ok: false });
    } catch (error) {
      if (controller.signal.aborted) return ok({ session, ok: false });
      return fail({
        code: 'converse-failed',
        message: `O Claude Code parou: ${error instanceof Error ? error.message : String(error)}`,
      });
    } finally {
      inbox.close();
    }
  }
}
