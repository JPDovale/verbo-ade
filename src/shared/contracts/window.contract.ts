import { z } from 'zod';
import { defineContract } from '../kernel/contract';

const state = z.strictObject({ maximized: z.boolean() });

/** A janela do app: a barra de título é do próprio app, e os botões dela chamam estas operações. */
export const windowContract = defineContract('window', {
  minimize: { input: z.strictObject({}), output: state },
  maximize: { input: z.strictObject({}), output: state },
  close: { input: z.strictObject({}), output: state },
  state: { input: z.strictObject({}), output: state },
});
