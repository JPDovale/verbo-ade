import { z } from 'zod';

/** O nome de um servidor MCP: a chave dele na configuração do provedor (letras, dígitos, `-` e `_`). */
const mcpNameSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]+$/, 'Use letras, dígitos, hífens e sublinhados.');

/** Pares nome → valor (as variáveis de ambiente, os cabeçalhos HTTP). */
const pairsSchema = z.record(z.string().min(1), z.string());

/**
 * Um servidor MCP de uma conta: um processo local (o comando, os argumentos e as variáveis) ou um
 * endereço HTTP (com os cabeçalhos, como o de autorização).
 */
export const mcpServerSchema = z.discriminatedUnion('transport', [
  z.strictObject({
    name: mcpNameSchema,
    transport: z.literal('stdio'),
    command: z.string().trim().min(1),
    args: z.array(z.string()),
    env: pairsSchema,
  }),
  z.strictObject({
    name: mcpNameSchema,
    transport: z.literal('http'),
    url: z.url(),
    headers: pairsSchema,
  }),
]);

/** Os servidores MCP de uma conta, sem nomes repetidos. */
export const mcpServersSchema = z
  .array(mcpServerSchema)
  .refine(
    (servers) => new Set(servers.map((server) => server.name)).size === servers.length,
    'Dois servidores MCP com o mesmo nome.',
  );

/** Uma ferramenta de um servidor MCP: o nome e o que ela faz. */
const mcpToolSchema = z.strictObject({
  name: z.string().min(1),
  description: z.string().optional(),
});

/**
 * Um servidor MCP como o provedor o vê agora: se conectou (ou por que não) e as ferramentas que ele
 * oferece.
 */
export const mcpInventorySchema = z.strictObject({
  server: mcpNameSchema,
  status: z.enum(['connected', 'failed', 'needs-auth', 'pending']),
  detail: z.string().optional(),
  tools: z.array(mcpToolSchema),
});

/**
 * O acesso de um agente a um servidor MCP da conta dele: o servidor e, quando só algumas, as
 * ferramentas que ele pode usar (sem a lista, todas).
 */
export const mcpAccessSchema = z.strictObject({
  server: mcpNameSchema,
  tools: z.array(z.string().min(1)).optional(),
});

export type McpServer = z.infer<typeof mcpServerSchema>;
export type McpInventory = z.infer<typeof mcpInventorySchema>;
export type McpAccess = z.infer<typeof mcpAccessSchema>;
