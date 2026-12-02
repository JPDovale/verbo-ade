import { z } from 'zod';
import { mcpAccessSchema } from './mcp.schema';
import { avatarSchema, codenameSchema } from './star.schema';

/** Um identificador legível e estável: o nome do arquivo de um agente, o id de uma conta. */
export const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use kebab-case: letras minúsculas, dígitos e hífens.');

/** Como o agente roda no Claude Code: modelo, esforço e o que ele pode fazer sem perguntar. */
const claudeCodeRuntimeSchema = z.strictObject({
  provider: z.literal('claude-code'),
  model: z.string().min(1),
  effort: z.enum(['low', 'medium', 'high', 'xhigh', 'max']),
  permissionMode: z.enum([
    'default',
    'acceptEdits',
    'plan',
    'dontAsk',
    'auto',
    'bypassPermissions',
  ]),
  allowedTools: z.array(z.string().min(1)).default([]),
  disallowedTools: z.array(z.string().min(1)).default([]),
});

/** Como o agente roda no Codex: modelo, esforço de raciocínio, aprovações, sandbox, rede e busca na web. */
const codexRuntimeSchema = z.strictObject({
  provider: z.literal('codex'),
  model: z.string().min(1),
  reasoningEffort: z.enum(['minimal', 'low', 'medium', 'high', 'xhigh', 'max']),
  approvalPolicy: z.enum(['untrusted', 'on-failure', 'on-request', 'never']),
  sandbox: z.enum(['read-only', 'workspace-write', 'danger-full-access']),
  /** Se os comandos da sandbox podem usar a rede (o `networkAccessEnabled` do Codex). */
  networkAccess: z.boolean().optional(),
  /** A busca na web do Codex: desligada, do cache ou ao vivo (o `webSearchMode`). */
  webSearch: z.enum(['disabled', 'cached', 'live']).optional(),
});

/** Como algo roda num provedor (um agente, um chat): o modelo, o esforço e as permissões. */
export const runtimeSchema = z.discriminatedUnion('provider', [
  claudeCodeRuntimeSchema,
  codexRuntimeSchema,
]);

/** Um modelo que o Verbo ADE oferece, e o provedor que o roda. */
export interface ModelChoice {
  readonly id: string;
  readonly name: string;
  readonly provider: Runtime['provider'];
}

/** O modelo padrão de quem não escolhe outro. */
export const DEFAULT_MODEL: ModelChoice = {
  id: 'claude-opus-5-5',
  name: 'Opus 5.5',
  provider: 'claude-code',
};

/** Os modelos oferecidos (ao criar um agente, a um subagente): os do Claude Code e os do Codex. */
export const MODELS: readonly ModelChoice[] = [
  { id: 'claude-fable-5-2', name: 'Fable 5.2', provider: 'claude-code' },
  DEFAULT_MODEL,
  { id: 'claude-sonnet-5-5', name: 'Sonnet 5.5', provider: 'claude-code' },
  { id: 'claude-haiku-5-5', name: 'Haiku 5.5', provider: 'claude-code' },
  { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol', provider: 'codex' },
  { id: 'gpt-6.2-astra', name: 'GPT-6.2 Astra', provider: 'codex' },
  { id: 'gpt-6.1-terra', name: 'GPT-6.1 Terra', provider: 'codex' },
  { id: 'gpt-6-luna', name: 'GPT-6 Luna', provider: 'codex' },
];

/** O nome de um script de eval, direto na pasta `evals/` do agente (letras, dígitos, `.`, `-` e `_`). */
export const scriptFileSchema = z
  .string()
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9._-]*$/,
    'Use um nome de arquivo: letras, dígitos, ".", "-" e "_".',
  );

/** Quantas rodadas de trabalho um agente tem quando o arquivo não diz: a primeira e mais duas. */
export const DEFAULT_ATTEMPTS = 3;

/**
 * Uma verificação determinística do trabalho do agente, que roda quando ele termina um turno e só
 * passa com código 0: um script da pasta `evals/` dele (`evals/<arquivo>`, rodado na pasta em que o
 * agente trabalha, pelo shebang ou pelo `sh`) ou uma bateria dos testes do projeto (`suite`, pelo
 * id, na fila de testes, com o código da pasta como está). `timeout`, em minutos, vale para o script
 * (10, sem ele); a bateria tem o dela.
 */
const agentEvalSchema = z
  .strictObject({
    name: z.string().trim().min(1),
    script: z
      .string()
      .regex(/^evals\/[A-Za-z0-9][A-Za-z0-9._-]*$/, 'Use evals/<arquivo>.')
      .optional(),
    suite: slugSchema.optional(),
    timeout: z.number().int().min(1).max(180).optional(),
  })
  .refine(
    (check) => (check.script === undefined) !== (check.suite === undefined),
    'Cada eval tem um script ou uma suite (só um dos dois).',
  );

/** O frontmatter de `~/.verbo-ade/agents/<slug>.md`: o corpo do arquivo é o prompt de sistema. */
export const agentFrontmatterSchema = z.strictObject({
  name: z.string().min(1),
  description: z.string().default(''),
  /** O codinome, um nome de estrela do catálogo (o `name` é o que o usuário escolheu). */
  codename: codenameSchema.optional(),
  /** O corpo e a cor do mascote (uma estrelinha) que representa o agente. */
  avatar: avatarSchema.optional(),
  runtime: runtimeSchema,
  /**
   * Os servidores MCP da conta que o agente pode usar e, em cada um, quais ferramentas (sem a
   * lista, nenhum: o chat da conta usa todos, o agente só o que recebeu).
   */
  mcp: z.array(mcpAccessSchema).optional(),
  /**
   * As verificações que dizem que o trabalho do agente terminou, na ordem: quando ele termina o turno
   * de uma tarefa, todas rodam; se alguma falha, ele recebe a saída para corrigir.
   */
  evals: z
    .array(agentEvalSchema)
    .refine(
      (checks) => new Set(checks.map((check) => check.name)).size === checks.length,
      'Cada eval com um nome diferente.',
    )
    .optional(),
  /** Quantas rodadas de trabalho ele tem para os evals passarem (1 a 10; `DEFAULT_ATTEMPTS` sem ele). */
  attempts: z.number().int().min(1).max(10).optional(),
});

/** Um agente: o arquivo inteiro, com o nome dele (`slug`) e o prompt de sistema. */
export const agentSchema = agentFrontmatterSchema.extend({
  slug: slugSchema,
  systemPrompt: z.string(),
});

export type Agent = z.infer<typeof agentSchema>;
export type Runtime = z.infer<typeof runtimeSchema>;
export type AgentEval = z.infer<typeof agentEvalSchema>;
