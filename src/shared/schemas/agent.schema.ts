import { z } from 'zod';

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

/** Como o agente roda no Codex: modelo, esforço de raciocínio, aprovações e sandbox. */
const codexRuntimeSchema = z.strictObject({
  provider: z.literal('codex'),
  model: z.string().min(1),
  reasoningEffort: z.enum(['minimal', 'low', 'medium', 'high', 'xhigh', 'max']),
  approvalPolicy: z.enum(['untrusted', 'on-failure', 'on-request', 'never']),
  sandbox: z.enum(['read-only', 'workspace-write', 'danger-full-access']),
});

const runtimeSchema = z.discriminatedUnion('provider', [
  claudeCodeRuntimeSchema,
  codexRuntimeSchema,
]);

/** O frontmatter de `~/.imago/agents/<slug>.md`: o corpo do arquivo é o prompt de sistema. */
export const agentFrontmatterSchema = z.strictObject({
  name: z.string().min(1),
  description: z.string().default(''),
  runtime: runtimeSchema,
});

/** Um agente: o arquivo inteiro, com o nome dele (`slug`) e o prompt de sistema. */
export const agentSchema = agentFrontmatterSchema.extend({
  slug: slugSchema,
  systemPrompt: z.string(),
});

export type Agent = z.infer<typeof agentSchema>;
