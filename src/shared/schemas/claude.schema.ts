import { z } from 'zod';
import { CONTEXT_PARTS, type ContextPart } from './chat.schema';
import type { Quota, QuotaWindow } from './connection.schema';

/** Uma janela do plano como o Claude Code a manda: o quanto foi usado e quando ela recomeça. */
const limitSchema = z
  .object({ utilization: z.number().nullable(), resets_at: z.string().nullable().optional() })
  .nullable()
  .optional();

/** As janelas do plano que o Verbo ADE mostra, com o nome de cada uma no Claude Code. */
const LIMITS = [
  ['five_hour', 'session'],
  ['seven_day', 'weekly'],
  ['seven_day_opus', 'opus'],
  ['seven_day_sonnet', 'sonnet'],
] as const;

type Limits = Partial<Record<(typeof LIMITS)[number][0], z.infer<typeof limitSchema>>>;

/** As janelas do plano que têm uso, na ordem do Verbo ADE. */
function windowsOf(limits: Limits): QuotaWindow[] {
  return LIMITS.flatMap(([name, kind]) => {
    const limit = limits[name];
    if (!limit || limit.utilization === null) return [];
    const used = Math.min(100, Math.max(0, limit.utilization));
    return typeof limit.resets_at === 'string'
      ? [{ kind, used, resetsAt: limit.resets_at }]
      : [{ kind, used }];
  });
}

/** No limite, perto dele (85%) ou tudo bem, pela janela mais usada. */
function levelOf(most: number): Quota['status'] {
  if (most >= 100) return 'limited';
  return most >= 85 ? 'warning' : 'ok';
}

/** O uso do plano que a sessão do Claude Code relata, já como o uso da conta no Verbo ADE. */
export const claudeUsageSchema = z
  .object({
    subscription_type: z.string().nullable().optional(),
    rate_limits_available: z.boolean(),
    rate_limits: z
      .object(Object.fromEntries(LIMITS.map(([name]) => [name, limitSchema])))
      .nullable()
      .optional(),
  })
  .transform((report): Quota => {
    if (!report.rate_limits_available || !report.rate_limits)
      return { status: 'ok', windows: [], detail: 'Sem limites de plano nesta conta.' };
    const windows = windowsOf(report.rate_limits);
    const status = levelOf(Math.max(0, ...windows.map((window) => window.used)));
    const plan = report.subscription_type;
    return plan ? { status, plan, windows } : { status, windows };
  });

const optionSchema = z.object({ label: z.string().min(1), description: z.string() });

/** Uma pergunta do `AskUserQuestion`, como o Claude Code a manda (o resto, como as prévias, fica de fora). */
const questionSchema = z.object({
  question: z.string().min(1),
  header: z.string(),
  options: z.array(optionSchema),
  multiSelect: z.boolean(),
});

/** A entrada do `AskUserQuestion`: as perguntas do assistente para a pessoa. */
export const claudeQuestionsSchema = z.object({ questions: z.array(questionSchema).min(1) });

/** Onde cada linha do `/context` do Claude Code entra nas partes da janela do Verbo ADE. */
const CONTEXT_ROWS: Readonly<Record<string, ContextPart>> = {
  system_prompt: 'system',
  system_tools: 'system',
  mcp_tools: 'mcp',
  mcp_instructions: 'mcp',
  custom_agents: 'agents',
  memory_files: 'memory',
  skills: 'skills',
  messages: 'messages',
  autocompact_buffer: 'buffer',
  compact_buffer: 'buffer',
};

/**
 * O `/context` do Claude Code (o `getContextUsage` do SDK) como o uso da janela: os tokens em uso, a
 * janela contra a qual ele mede e as partes, na ordem do Verbo ADE. As ferramentas adiadas não
 * ocupam a janela e o espaço livre é o que sobra: nenhum dos dois vira parte; uma linha que o Verbo
 * não conhece conta como do sistema.
 */
export const claudeContextSchema = z
  .object({
    totalTokens: z.number().nonnegative(),
    rawMaxTokens: z.number().positive(),
    categories: z.array(
      z.object({
        id: z.string().optional(),
        tokens: z.number().nonnegative(),
        kind: z.string(),
      }),
    ),
  })
  .transform(({ totalTokens, rawMaxTokens, categories }) => {
    const sums = new Map<ContextPart, number>();
    for (const row of categories) {
      if (row.kind !== 'used' && row.kind !== 'buffer') continue;
      const part = CONTEXT_ROWS[row.id ?? ''] ?? (row.kind === 'buffer' ? 'buffer' : 'system');
      sums.set(part, (sums.get(part) ?? 0) + Math.round(row.tokens));
    }
    return {
      used: Math.round(totalTokens),
      limit: Math.round(rawMaxTokens),
      parts: CONTEXT_PARTS.flatMap((part) => {
        const tokens = sums.get(part) ?? 0;
        return tokens > 0 ? [{ part, tokens }] : [];
      }),
    };
  });
