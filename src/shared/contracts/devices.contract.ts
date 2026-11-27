import { z } from 'zod';
import { deviceSchema } from '../schemas/host.schema';
import { defineContract } from '../kernel/contract';

/**
 * As máquinas pareadas com o servidor: um código de pareamento (curto e de uso único, que vale por
 * alguns minutos), a lista delas e revogar uma (o token dela para de valer na hora).
 */
export const devicesContract = defineContract('devices', {
  pair: {
    input: z.strictObject({}),
    output: z.strictObject({ code: z.string(), minutes: z.number().int().positive() }),
  },
  list: { input: z.strictObject({}), output: z.strictObject({ devices: z.array(deviceSchema) }) },
  revoke: {
    input: z.strictObject({ id: z.string().min(1) }),
    output: z.strictObject({ id: z.string() }),
  },
});
