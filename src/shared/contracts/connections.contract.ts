import { z } from 'zod';
import { slugSchema } from '../schemas/agent.schema';
import { connectionSchema, providerSchema } from '../schemas/connection.schema';
import { defineContract } from '../kernel/contract';

const byId = z.strictObject({ id: slugSchema });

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
  login: { input: byId, output: z.strictObject({ id: slugSchema, detail: z.string() }) },
  status: {
    input: byId,
    output: z.strictObject({ id: slugSchema, signedIn: z.boolean(), detail: z.string() }),
  },
  test: {
    input: z.strictObject({ id: slugSchema, prompt: z.string().min(1).optional() }),
    output: z.strictObject({ id: slugSchema, reply: z.string() }),
  },
  bind: {
    input: z.strictObject({ agent: slugSchema, connection: slugSchema.nullable() }),
    output: z.strictObject({ agent: slugSchema, connection: slugSchema.nullable() }),
  },
});
