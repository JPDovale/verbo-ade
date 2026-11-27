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
});

/** Um agente: o arquivo inteiro, com o nome dele (`slug`) e o prompt de sistema. */
export const agentSchema = agentFrontmatterSchema.extend({
  slug: slugSchema,
  systemPrompt: z.string(),
});

export type Agent = z.infer<typeof agentSchema>;
export type Runtime = z.infer<typeof runtimeSchema>;
