import { z } from 'zod';
import { defineContract } from '../kernel/contract';
import { machineUsageSchema } from '../schemas/machine.schema';

/** A máquina onde o servidor roda: o quanto ela gasta de CPU e de memória agora. */
export const machineContract = defineContract('machine', {
  usage: { input: z.strictObject({}), output: machineUsageSchema },
});
