import { z } from 'zod';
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

/** Dois dígitos, com zero à esquerda. */
function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Um instante em segundos desde 1970 (UTC) em ISO 8601, pela conta do calendário civil (o algoritmo
 * de Howard Hinnant), sem ler o relógio.
 */
function isoOf(seconds: number): string {
  const days = Math.floor(seconds / 86_400);
  const rest = seconds - days * 86_400;
  const shifted = days + 719_468;
  const era = Math.floor(shifted / 146_097);
  const dayOfEra = shifted - era * 146_097;
  const yearOfEra = Math.floor(
    (dayOfEra -
      Math.floor(dayOfEra / 1460) +
      Math.floor(dayOfEra / 36_524) -
      Math.floor(dayOfEra / 146_096)) /
      365,
  );
  const dayOfYear =
    dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  const shiftedMonth = Math.floor((5 * dayOfYear + 2) / 153);
  const day = dayOfYear - Math.floor((153 * shiftedMonth + 2) / 5) + 1;
  const month = shiftedMonth < 10 ? shiftedMonth + 3 : shiftedMonth - 9;
  const year = yearOfEra + era * 400 + (month <= 2 ? 1 : 0);
  const time = [Math.floor(rest / 3600), Math.floor((rest % 3600) / 60), Math.floor(rest % 60)];
  return `${String(year)}-${pad(month)}-${pad(day)}T${time.map(pad).join(':')}.000Z`;
}

/** Uma janela do Codex: a de 5 horas, a semanal ou outra, quanto foi usado e quando recomeça. */
function windowOf(window: z.infer<typeof rateWindowSchema>): QuotaWindow[] {
  if (!window) return [];
  const kind = KINDS[window.windowDurationMins ?? 0] ?? 'other';
  const used = Math.min(100, Math.max(0, window.usedPercent));
  if (window.resetsAt === null) return [{ kind, used }];
  return [{ kind, used, resetsAt: isoOf(window.resetsAt) }];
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

/** O resultado do `thread/start` e do `thread/resume`: a thread (a sessão do chat). */
export const codexThreadSchema = z.object({ thread: z.object({ id: z.string() }) });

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

/** `item/commandExecution/requestApproval`: o comando, o porquê e as decisões que ele aceita. */
export const codexCommandAskSchema = z
  .object({
    command: z.string().nullable().optional(),
    commandActions: actionsSchema,
    reason: reasonSchema,
    proposedExecpolicyAmendment: z.array(z.string()).nullable().optional(),
    availableDecisions: z.array(z.unknown()).nullable().optional(),
  })
  .transform((asked) => ({
    ...asked,
    text: commandText(asked.command ?? '', asked.commandActions),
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
export const codexFileAskSchema = z.object({
  itemId: z.string(),
  reason: reasonSchema,
  grantRoot: z.string().nullable().optional(),
});

/** `mcpServer/elicitation/request`: um servidor MCP pedindo uma confirmação. */
export const codexElicitationSchema = z.object({
  serverName: z.string(),
  message: z.string(),
  mode: z.string(),
});

/** `item/tool/requestUserInput`: perguntas com opções. */
export const codexInputAskSchema = z.object({
  questions: z.array(
    z.object({
      id: z.string(),
      header: z.string(),
      question: z.string(),
      options: z
        .array(z.object({ label: z.string(), description: z.string() }))
        .nullable()
        .optional(),
    }),
  ),
});

export type CodexItem = z.infer<typeof codexItemSchema>;
export type CodexCommand = z.infer<typeof codexCommandSchema>;
export type CodexMcpCall = z.infer<typeof codexMcpCallSchema>;
export type CodexQuestions = z.infer<typeof codexInputAskSchema>['questions'];
