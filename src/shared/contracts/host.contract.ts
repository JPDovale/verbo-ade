import { z } from 'zod';
import { hostStatusSchema, networkSchema } from '../schemas/host.schema';
import { defineContract } from '../kernel/contract';

/**
 * O servidor em si: como ele está, reiniciar (para carregar o código novo depois de uma atualização,
 * só sem turno rodando) e o acesso pela rede.
 */
export const hostContract = defineContract('host', {
  status: { input: z.strictObject({}), output: hostStatusSchema },
  restart: { input: z.strictObject({}), output: z.strictObject({ restarting: z.boolean() }) },
  network: { input: networkSchema, output: hostStatusSchema },
});
