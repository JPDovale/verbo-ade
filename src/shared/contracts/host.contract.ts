import { z } from 'zod';
import { hostStatusSchema } from '../schemas/host.schema';
import { defineContract } from '../kernel/contract';

/**
 * O servidor em si: como ele está e reiniciar (para carregar o código novo depois de uma
 * atualização, só sem turno rodando).
 */
export const hostContract = defineContract('host', {
  status: { input: z.strictObject({}), output: hostStatusSchema },
  restart: { input: z.strictObject({}), output: z.strictObject({ restarting: z.boolean() }) },
});
