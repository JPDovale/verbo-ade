import { z } from 'zod';
import { slugSchema } from '../schemas/agent.schema';
import { accountUsageSchema, connectionSchema, providerSchema } from '../schemas/connection.schema';
import { harnessDescriptorSchema } from '../schemas/harness.schema';
import { mcpInventorySchema, mcpServersSchema } from '../schemas/mcp.schema';
import { defineContract } from '../kernel/contract';
import { defineEvents } from '../kernel/events';

const byId = z.strictObject({ id: slugSchema });
const serversOf = z.strictObject({ id: slugSchema, servers: mcpServersSchema });
const signInOutput = z.strictObject({ id: slugSchema, signedIn: z.boolean(), detail: z.string() });

/** Uma conta nova: por assinatura (login do CLI) ou com a API key, que só passa por aqui. */
const addInput = z.discriminatedUnion('auth', [
  z.strictObject({
    provider: providerSchema,
    label: z.string().min(1),
    auth: z.literal('subscription'),
  }),
  z.strictObject({
    provider: providerSchema,
    label: z.string().min(1),
    auth: z.literal('api-key'),
    apiKey: z.string().min(1),
  }),
]);

/** As contas dos provedores de agentes, cada uma no seu ambiente isolado. */
export const connectionsContract = defineContract('connections', {
  list: {
    input: z.strictObject({}),
    output: z.strictObject({ connections: z.array(connectionSchema) }),
  },
  /**
   * Os harnesses de agentes que o servidor tem, na ordem dele (o primeiro é o padrão): o que cada
   * adapter declara (o id, o nome, os modelos, o esforço, as permissões e as ferramentas).
   */
  harnesses: {
    input: z.strictObject({}),
    output: z.strictObject({ harnesses: z.array(harnessDescriptorSchema) }),
  },
  /** O uso do plano de cada conta agora (as janelas de 5 horas, semanal…), perguntado ao provedor. */
  usage: {
    input: z.strictObject({}),
    output: z.strictObject({ accounts: z.array(accountUsageSchema) }),
  },
  add: { input: addInput, output: connectionSchema },
  remove: { input: byId, output: byId },
  /**
   * Começa o login por assinatura: a página do provedor (e se ele pode mostrar um código). Num login
   * por dispositivo (a interface é de outra máquina), também o código de uso único para digitar nela.
   */
  login: {
    input: z.strictObject({
      id: slugSchema,
      /** A interface que pede é de outra máquina: o login volta por dispositivo. */
      remote: z.boolean().optional(),
    }),
    output: z.strictObject({
      id: slugSchema,
      url: z.url(),
      needsCode: z.boolean(),
      userCode: z.string().min(1).optional(),
    }),
  },
  /** O código que o provedor mostrou, de volta para o CLI. */
  answer: {
    input: z.strictObject({ id: slugSchema, code: z.string().trim().min(1) }),
    output: byId,
  },
  /** Espera o login terminar: como a conta ficou. */
  finish: { input: byId, output: signInOutput },
  cancel: { input: byId, output: byId },
  status: { input: byId, output: signInOutput },
  test: {
    input: z.strictObject({ id: slugSchema, prompt: z.string().min(1).optional() }),
    output: z.strictObject({ id: slugSchema, reply: z.string() }),
  },
  /** Os servidores MCP da conta (o chat dela usa todos; um agente, os que recebeu). */
  mcps: { input: byId, output: serversOf },
  /** Troca os servidores MCP da conta pelos dados (guardados criptografados). */
  configure: { input: serversOf, output: serversOf },
  /** Os servidores MCP da conta como o provedor os vê agora: se conectam e as ferramentas de cada um. */
  tools: {
    input: byId,
    output: z.strictObject({ id: slugSchema, servers: z.array(mcpInventorySchema) }),
  },
  bind: {
    input: z.strictObject({ agent: slugSchema, connection: slugSchema.nullable() }),
    output: z.strictObject({ agent: slugSchema, connection: slugSchema.nullable() }),
  },
});

/**
 * O que o servidor avisa das contas: `changed`, uma conta entrou, saiu ou terminou o login;
 * `harnesses`, um harness listou modelos diferentes dos que declarava.
 */
export const connectionsEvents = defineEvents('connections', {
  changed: z.strictObject({}),
  harnesses: z.strictObject({}),
});
