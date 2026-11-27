import { z } from 'zod';
import { defineContract } from '../kernel/contract';

const state = z.strictObject({ maximized: z.boolean() });

/** A janela do app: a barra de título é do próprio app, e os botões dela chamam estas operações. */
export const windowContract = defineContract('window', {
  minimize: { input: z.strictObject({}), output: state },
  maximize: { input: z.strictObject({}), output: state },
  close: { input: z.strictObject({}), output: state },
  state: { input: z.strictObject({}), output: state },
  /**
   * O diálogo de escolher uma pasta, do sistema, sobre a janela: o caminho escolhido, ou `null`
   * quando a pessoa cancela. O título diz para que é a pasta.
   */
  folder: {
    input: z.strictObject({ title: z.string().min(1) }),
    output: z.strictObject({ path: z.string().min(1).nullable() }),
  },
});
