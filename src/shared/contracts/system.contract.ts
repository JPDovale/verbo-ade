import { z } from 'zod';
import { defineContract } from '../kernel/contract';

/** O que o app sabe sobre o próprio runtime. */
export const systemContract = defineContract('system', {
  versions: {
    input: z.strictObject({}),
    output: z.strictObject({ electron: z.string(), chrome: z.string(), node: z.string() }),
  },
});
