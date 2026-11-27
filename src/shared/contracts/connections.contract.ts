import { z } from 'zod';
import { slugSchema } from '../schemas/agent.schema';
import { connectionSchema, providerSchema } from '../schemas/connection.schema';
import { defineContract } from '../kernel/contract';

const byId = z.strictObject({ id: slugSchema });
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
  add: { input: addInput, output: connectionSchema },
  remove: { input: byId, output: byId },
  /** Começa o login por assinatura: a página do provedor (e se ele pode mostrar um código). */
  login: {
    input: byId,
    output: z.strictObject({ id: slugSchema, url: z.url(), needsCode: z.boolean() }),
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
  bind: {
    input: z.strictObject({ agent: slugSchema, connection: slugSchema.nullable() }),
    output: z.strictObject({ agent: slugSchema, connection: slugSchema.nullable() }),
  },
});
