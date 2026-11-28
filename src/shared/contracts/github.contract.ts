import { z } from 'zod';
import { slugSchema } from '../schemas/agent.schema';
import { githubAccountSchema, githubStatusSchema } from '../schemas/github.schema';
import { defineContract } from '../kernel/contract';

const byId = z.strictObject({ id: slugSchema });

/** As contas do GitHub desta máquina, cada uma na sua pasta isolada do `gh`. */
export const githubContract = defineContract('github', {
  list: {
    input: z.strictObject({}),
    output: z.strictObject({ accounts: z.array(githubAccountSchema) }),
  },
  /**
   * Começa o login de uma conta pelo navegador (o fluxo de dispositivo do GitHub): a página e o
   * código que a pessoa digita nela. Sem id, uma conta nova; com ele, entra de novo nessa conta.
   */
  login: {
    input: z.strictObject({ id: slugSchema.optional() }),
    output: z.strictObject({ id: slugSchema, url: z.url(), code: z.string().min(1) }),
  },
  /** Espera o login terminar: como a conta ficou. */
  finish: { input: byId, output: githubStatusSchema },
  /** Desiste do login (uma conta nova que ele criou some). */
  cancel: { input: byId, output: byId },
  /** Tira a conta desta máquina (a pasta dela, com o token, some). */
  remove: { input: byId, output: byId },
});
