import { z } from 'zod';
import { linkStateSchema, serverProfileSchema } from '../schemas/host.schema';
import { serverInfoSchema } from '../schemas/wire.schema';
import { defineContract } from '../kernel/contract';

/** Um servidor conhecido, com o estado da conexão quando é o ativo. */
const serverSchema = serverProfileSchema.extend({
  state: linkStateSchema.nullable(),
  info: serverInfoSchema.nullable(),
  error: z.string().nullable(),
});

const listSchema = z.strictObject({ active: z.string(), servers: z.array(serverSchema) });

/**
 * Os servidores que esta interface conhece (atendido pelo processo principal, não pelo servidor): o
 * desta máquina e os remotos (uma VM, outra máquina da rede privada), pareados com um código. A
 * interface fala com um de cada vez: o ativo.
 */
export const serversContract = defineContract('servers', {
  list: { input: z.strictObject({}), output: listSchema },
  add: {
    input: z.strictObject({
      name: z.string().trim().min(1).max(80),
      address: z
        .string()
        .trim()
        .regex(/^wss?:\/\/[^\s/]+(?::\d+)?\/?$/),
      code: z.string().trim().min(1),
    }),
    output: listSchema,
  },
  remove: { input: z.strictObject({ id: z.string().min(1) }), output: listSchema },
  select: { input: z.strictObject({ id: z.string().min(1) }), output: listSchema },
});
