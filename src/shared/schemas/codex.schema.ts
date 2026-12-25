import { z } from 'zod';
import { isoOf } from '../kernel/calendar';
import { offeredModels, type HarnessModels } from '../kernel/harness';
import { delegateCallSchema, type Answer, type AppTool, type Ask, type Turn } from './chat.schema';
import type { CommandGate } from './command.schema';
import type { Quota, QuotaWindow, SignInStatus } from './connection.schema';
import { mcpServerSchema, type McpInventory } from './mcp.schema';

/**
 * O que o app-server do Codex manda (JSON-RPC, protocolo v2): só os campos que o Verbo ADE lê. Os
 * objetos não são estritos, porque o Codex acrescenta campos a cada versão.
 */

/** Uma janela de uso do plano: quanto foi usado, quanto ela dura (em minutos) e quando recomeça. */
const rateWindowSchema = z
  .object({
    usedPercent: z.number(),
    windowDurationMins: z.number().nullable(),
    resetsAt: z.number().nullable(),
  })
  .nullable();

/** As janelas do Codex pela duração, em minutos: a de 5 horas e a semanal. */
const KINDS: Readonly<Record<number, QuotaWindow['kind']>> = { 300: 'session', 10_080: 'weekly' };

/** Uma janela do Codex: a de 5 horas, a semanal ou outra, quanto foi usado e quando recomeça. */
function windowOf(window: z.infer<typeof rateWindowSchema>): QuotaWindow[] {
  if (!window) return [];
  const kind = KINDS[window.windowDurationMins ?? 0] ?? 'other';
  const used = Math.min(100, Math.max(0, window.usedPercent));
  if (window.resetsAt === null) return [{ kind, used }];
  return [{ kind, used, resetsAt: isoOf(Math.floor(window.resetsAt) * 1000) }];
}

/** No limite, perto dele (85%) ou tudo bem, pela janela mais usada. */
function levelOf(windows: readonly QuotaWindow[], blocked: boolean): Quota['status'] {
  const most = Math.max(0, ...windows.map((window) => window.used));
  if (blocked || most >= 100) return 'limited';
  return most >= 85 ? 'warning' : 'ok';
}

/** O resultado do `account/rateLimits/read`, já como o uso da conta no Verbo ADE. */
export const codexRateLimitsSchema = z
  .object({
    ordinaryUsageAllowed: z.boolean().nullable(),
    rateLimits: z.object({
      primary: rateWindowSchema,
      secondary: rateWindowSchema,
      planType: z.string().nullable(),
      rateLimitReachedType: z.string().nullable(),
    }),
  })
  .transform((answer): Quota => {
    const limits = answer.rateLimits;
    const windows = [...windowOf(limits.primary), ...windowOf(limits.secondary)];
    const blocked = answer.ordinaryUsageAllowed === false || limits.rateLimitReachedType !== null;
    const status = levelOf(windows, blocked);
    return limits.planType ? { status, plan: limits.planType, windows } : { status, windows };
  });

/** O resultado do `account/read`: se a conta está conectada e, numa assinatura, o e-mail dela. */
export const codexAccountSchema = z
  .object({
    account: z.object({ type: z.string(), email: z.string().nullable().optional() }).nullable(),
  })
  .transform(({ account }): SignInStatus => {
    if (account === null) return { signedIn: false, detail: 'Não conectada: faça o login.' };
    if (!account.email) return { signedIn: true, detail: 'Conectada.' };
    return { signedIn: true, detail: `Conectada (${account.email}).`, email: account.email };
  });

/** O resultado do `model/list`: os modelos que o Codex oferece à conta. */
const modelListSchema = z
  .object({
    data: z.array(
      z.object({
        model: z.string().min(1),
        displayName: z.string().min(1),
        hidden: z.boolean().optional(),
        isDefault: z.boolean().optional(),
      }),
    ),
  })
  .transform(({ data }) => {
    const shown = data.filter((model) => model.hidden !== true);
    return {
      models: shown.map((model) => ({ id: model.model, name: model.displayName })),
      fallback: shown.find((model) => model.isDefault === true)?.model,
    };
  });

/**
 * Os modelos do `model/list` (fora os escondidos), cada um pelo id e o nome, e o padrão (o que o
 * Codex marca, ou `fallback`). Nenhum, numa lista vazia ou fora da forma.
 */
export function codexModelsOf(result: unknown, fallback: string): HarnessModels | undefined {
  const listed = modelListSchema.safeParse(result);
  if (!listed.success) return undefined;
  return offeredModels(listed.data.models, [listed.data.fallback, fallback]);
}

/** O consumo de uma thread do Codex, numa parte (o total ou o último turno). */
const spendSchema = z.object({
  inputTokens: z.number().int().nonnegative(),
  cachedInputTokens: z.number().int().nonnegative(),
  cacheWriteInputTokens: z.number().int().nonnegative().optional(),
  outputTokens: z.number().int().nonnegative(),
});

export type CodexSpend = z.infer<typeof spendSchema>;

/** O aviso do consumo da thread (`thread/tokenUsage/updated`): o total e o do último turno. */
export const codexSpendSchema = z.object({
  tokenUsage: z.object({ total: spendSchema, last: spendSchema }),
});

/** O consumo de agora menos o de antes, sem nada abaixo de zero. */
export function codexSpendDelta(total: CodexSpend, before: CodexSpend): CodexSpend {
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

/** O resultado do `thread/start` e do `thread/resume`: a thread (a sessão do chat). */
export const codexThreadSchema = z.object({ thread: z.object({ id: z.string() }) });

/**
 * O resultado do `hooks/list`: os hooks de cada pasta, com a chave, o arquivo de onde vêm, o hash
 * de agora e se já são de confiança (um hook sem confiança gravada não roda).
 */
export const codexHooksSchema = z.object({
  data: z.array(
    z.object({
      hooks: z.array(
        z.object({
          key: z.string(),
          sourcePath: z.string().nullish(),
          currentHash: z.string(),
          trustStatus: z.string(),
        }),
      ),
    }),
  ),
});

/** O resultado do `turn/start`: o turno, para interrompê-lo. */
export const codexTurnSchema = z.object({ turn: z.object({ id: z.string() }) });

const statusEntrySchema = z.object({
  name: z.string(),
  runtimeStatus: z.string().nullable().optional(),
  authStatus: z.string().optional(),
  toolsError: z.string().nullable().optional(),
  tools: z.record(
    z.string(),
    z.object({ name: z.string(), description: z.string().nullable().optional() }),
  ),
});

/** Como o servidor está, nas palavras do Verbo ADE. */
function serverStatus(server: z.infer<typeof statusEntrySchema>): McpInventory['status'] {
  if (server.runtimeStatus === 'authenticationRequired' || server.authStatus === 'notLoggedIn')
    return 'needs-auth';
  if (server.runtimeStatus === 'connected') return 'connected';
  const failed = ['failed', 'cancelled', 'disabled'].includes(server.runtimeStatus ?? '');
  return failed || server.toolsError ? 'failed' : 'pending';
}

/** O resultado do `mcpServerStatus/list`, já como cada servidor no Verbo ADE: o estado e as ferramentas. */
export const codexMcpStatusSchema = z.object({
  data: z.array(
    statusEntrySchema.transform((server): McpInventory => {
      const tools = Object.values(server.tools).map((tool) =>
        tool.description ? { name: tool.name, description: tool.description } : { name: tool.name },
      );
      const status = serverStatus(server);
      if (!server.toolsError) return { server: server.name, status, tools };
      return { server: server.name, status, detail: server.toolsError, tools };
    }),
  ),
});

const actionsSchema = z
  .array(z.object({ command: z.string() }))
  .nullable()
  .optional();

/** O comando como a pessoa o escreveria: o de dentro do shell, quando o Codex o reconhece. */
function commandText(command: string, actions: z.infer<typeof actionsSchema>): string {
  const known = actions ?? [];
  return known.length === 1 ? (known[0]?.command ?? command) : command;
}

/** Um comando, com o texto dele (`text`) como a pessoa o escreveria. */
const codexCommandSchema = z
  .object({
    type: z.literal('commandExecution'),
    id: z.string(),
    command: z.string(),
    commandActions: actionsSchema,
    aggregatedOutput: z.string().nullable().optional(),
    exitCode: z.number().nullable().optional(),
    status: z.string(),
  })
  .transform((item) => ({ ...item, text: commandText(item.command, item.commandActions) }));

const codexMcpCallSchema = z.object({
  type: z.literal('mcpToolCall'),
  id: z.string(),
  server: z.string(),
  tool: z.string(),
  arguments: z.unknown(),
  status: z.string(),
  error: z.object({ message: z.string() }).nullable().optional(),
  result: z
    .object({ content: z.array(z.unknown()) })
    .nullable()
    .optional(),
});

/** Os itens de uma thread que viram eventos do chat (os outros ficam de fora). */
export const codexItemSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('agentMessage'), id: z.string(), text: z.string() }),
  z
    .object({
      type: z.literal('reasoning'),
      id: z.string(),
      summary: z.array(z.string()).default([]),
      content: z.array(z.string()).default([]),
    })
    .transform((item) => ({ ...item, text: [...item.summary, ...item.content].join('\n\n') })),
  codexCommandSchema,
  z
    .object({
      type: z.literal('fileChange'),
      id: z.string(),
      changes: z.array(z.object({ path: z.string(), kind: z.object({ type: z.string() }) })),
      status: z.string(),
    })
    .transform((item) => {
      const summary = item.changes.map((change) => `${change.kind.type} ${change.path}`);
      return { ...item, summary: summary.join('\n') };
    }),
  codexMcpCallSchema,
  z.object({ type: z.literal('webSearch'), id: z.string(), query: z.string() }),
]);

/** `item/started` e `item/completed`. */
export const codexItemNoticeSchema = z.object({ item: z.unknown() });

/** Os pedaços de texto que chegam de um item (mensagem, raciocínio, saída de comando). */
export const codexDeltaSchema = z.object({ itemId: z.string(), delta: z.string() });

/**
 * `thread/tokenUsage/updated`, já como o uso da janela de contexto: os tokens do último pedido ao
 * modelo e, quando o Codex diz, o tamanho da janela.
 */
export const codexTokensSchema = z
  .object({
    tokenUsage: z.object({
      last: z.object({ totalTokens: z.number() }),
      modelContextWindow: z.number().nullable().optional(),
    }),
  })
  .transform(({ tokenUsage }) => {
    const used = tokenUsage.last.totalTokens;
    const limit = tokenUsage.modelContextWindow;
    return limit ? { type: 'usage' as const, used, limit } : { type: 'usage' as const, used };
  });

/** `turn/completed`: como o turno terminou. */
export const codexCompletedSchema = z.object({
  turn: z.object({
    status: z.string(),
    error: z.object({ message: z.string() }).nullable().optional(),
  }),
});

/** `error`: um erro do turno, e se o Codex vai tentar de novo. */
export const codexErrorSchema = z.object({
  error: z.object({ message: z.string() }),
  willRetry: z.boolean(),
});

const reasonSchema = z.string().nullable().optional();

/**
 * Um pedido do app-server que o chat responde: o que perguntar à pessoa, como devolver a resposta e,
 * numa edição, o item dela (o adapter mostra o resumo que guardou da edição).
 */
export interface CodexPrompt {
  readonly ask: Ask;
  readonly reply: (answer: Answer) => unknown;
  readonly item?: string;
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

/** `item/commandExecution/requestApproval`: o comando, o porquê e as decisões que ele aceita. */
export const codexCommandAskSchema = z
  .object({
    command: z.string().nullable().optional(),
    commandActions: actionsSchema,
    reason: reasonSchema,
    proposedExecpolicyAmendment: z.array(z.string()).nullable().optional(),
    availableDecisions: z.array(z.unknown()).nullable().optional(),
  })
  .transform((asked): CodexPrompt => ({
    ask: permission(
      'command',
      commandText(asked.command ?? '', asked.commandActions),
      asked.reason,
    ),
    reply: (answer) => ({
      decision: decisionOf(answer, asked.availableDecisions, asked.proposedExecpolicyAmendment),
    }),
  }));

/** Os servidores MCP de uma conta na configuração do Codex (`mcp_servers.<nome>`). */
export const codexMcpConfigSchema = z
  .array(mcpServerSchema)
  .transform((servers) =>
    Object.fromEntries(
      servers.map((server) => [
        server.name,
        server.transport === 'stdio'
          ? { command: server.command, args: server.args, env: server.env }
          : { url: server.url, http_headers: server.headers },
      ]),
    ),
  );

/** `item/fileChange/requestApproval`: a edição (pelo item) e o porquê. */
export const codexFileAskSchema = z
  .object({ itemId: z.string(), reason: reasonSchema, grantRoot: z.string().nullable().optional() })
  .transform((asked): CodexPrompt => ({
    ask: permission('patch', asked.grantRoot ?? '', asked.reason),
    reply: (answer) => ({ decision: decisionOf(answer) }),
    item: asked.itemId,
  }));

/** `mcpServer/elicitation/request`: um servidor MCP pedindo uma confirmação. */
export const codexElicitationSchema = z
  .object({ serverName: z.string(), message: z.string(), mode: z.string() })
  .transform(({ serverName, message, mode }): CodexPrompt => ({
    ask: permission(`mcp:${serverName}`, message, null),
    reply: (answer) => {
      if (decided(answer) === 'deny') return { action: 'decline' };
      return mode === 'url' ? { action: 'accept' } : { action: 'accept', content: {} };
    },
  }));

/** `item/tool/requestUserInput`: perguntas com opções; a resposta de cada uma, pelo id dela. */
export const codexInputAskSchema = z
  .object({
    questions: z
      .array(
        z.object({
          id: z.string(),
          header: z.string(),
          question: z.string(),
          options: z
            .array(z.object({ label: z.string(), description: z.string() }))
            .nullable()
            .optional(),
        }),
      )
      .min(1),
  })
  .transform(({ questions }): CodexPrompt => ({
    ask: {
      kind: 'questions',
      questions: questions.map(({ question, header, options }) => ({
        question,
        header,
        options: options ?? [],
        multiSelect: false,
      })),
    },
    reply: (answer) => {
      const given = answer.kind === 'questions' ? answer.answers : {};
      const answers = questions.map(({ id, question }) => [
        id,
        { answers: [given[question] ?? ''] },
      ]);
      return { answers: Object.fromEntries(answers) };
    },
  }));

export type CodexItem = z.infer<typeof codexItemSchema>;
export type CodexCommand = z.infer<typeof codexCommandSchema>;
export type CodexMcpCall = z.infer<typeof codexMcpCallSchema>;

// As ferramentas do app num turno do Codex: a `delegate`, as da fila de comandos (que os hooks do
// Codex chamam) e os hooks que as ligam ao Bash.

/** A ferramenta do app que passa tarefas aos agentes (o Codex a chama por `item/tool/call`). */
const DELEGATE = 'delegate';

/** O nome do servidor MCP do Verbo na thread (as ferramentas aparecem como `verbo.<nome>`). */
export const APP_SERVER = 'verbo';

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
export const commandHooksOf = (longWait: number) => ({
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
            timeout: longWait,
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
});

/** A resposta a uma ferramenta chamada com a entrada fora do schema: o motivo, sem rodar nada. */
function refusedEntry(error: z.ZodError): string {
  return `Entrada inválida: ${z.prettifyError(error)}`;
}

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
        const parsed = beforeSchema.safeParse(entry);
        if (!parsed.success) return refusedEntry(parsed.error);
        await gate.before(parsed.data);
        return '{}';
      },
    },
    {
      name: COMMAND_AFTER,
      description: 'Tira o comando da fila de comandos do projeto.',
      input: afterSchema,
      hidden: true,
      start: (entry) => {
        const parsed = afterSchema.safeParse(entry);
        if (!parsed.success) return Promise.resolve(refusedEntry(parsed.error));
        gate.after(parsed.data.id);
        return Promise.resolve('{}');
      },
    },
  ];
}

/** As ferramentas do app no turno: a `delegate` (se o chat delega), como as outras, e as outras. */
export function appToolsOf({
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
          start: (entry) => {
            const parsed = delegateCallSchema.safeParse(entry);
            return parsed.success
              ? calls.start(parsed.data)
              : Promise.resolve(refusedEntry(parsed.error));
          },
        },
      ]
    : [];
  return [...delegate, ...tools, ...commandTools(commands)];
}

/**
 * O que o Codex carrega antes da conversa, em tokens: as instruções dele e as ferramentas que vêm com
 * ele (o shell, o apply_patch, o plano). Estimado pelas primeiras leituras de chats curtos.
 */
const CODEX_BASE = 10_000;
/** Quantos caracteres valem um token, na estimativa. */
const CHARS_PER_TOKEN = 4;

/** Os tokens de um texto, estimados. */
function tokensOf(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

/** O que uma ferramenta do app ocupa no contexto: o nome, a descrição e a entrada, em JSON Schema. */
function toolTokens(tool: AppTool): number {
  return tokensOf(`${tool.name}${tool.description}${JSON.stringify(z.toJSONSchema(tool.input))}`);
}

/**
 * As partes de uma leitura do Codex, que só dá o total, estimadas: o prompt de sistema (o dele e as
 * instruções do agente), os MCPs (as ferramentas do app) e as mensagens (o resto do que está em uso).
 * Nenhuma passa do total.
 */
export function codexPartsOf(
  used: number,
  {
    instructions,
    tools,
  }: { readonly instructions?: string | undefined; readonly tools: readonly AppTool[] },
): { part: 'system' | 'mcp' | 'messages'; tokens: number }[] {
  const mcp = Math.min(
    used,
    tools.reduce((sum, tool) => sum + toolTokens(tool), 0),
  );
  const system = Math.min(used - mcp, CODEX_BASE + tokensOf(instructions ?? ''));
  return [
    { part: 'system', tokens: system },
    { part: 'mcp', tokens: mcp },
    { part: 'messages', tokens: used - mcp - system },
  ];
}
