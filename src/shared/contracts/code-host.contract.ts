import { z } from 'zod';
import { slugSchema } from '../schemas/agent.schema';
import {
  codeHostAccountSchema,
  codeHostSchema,
  codeHostStatusSchema,
} from '../schemas/code-host.schema';
import { defineContract } from '../kernel/contract';
import { defineEvents } from '../kernel/events';

const byId = z.strictObject({ id: slugSchema });

/** A hospedagem do código desta máquina e as contas dela, cada uma na sua pasta isolada. */
export const codeHostContract = defineContract('code-host', {
  /** A hospedagem como o adapter a declara: o id, o nome que a interface mostra e o que ela oferece. */
  describe: { input: z.strictObject({}), output: codeHostSchema },
  list: {
    input: z.strictObject({}),
    output: z.strictObject({ accounts: z.array(codeHostAccountSchema) }),
  },
  /**
   * Começa o login de uma conta pelo navegador (o fluxo de dispositivo): a página e o código que a
   * pessoa digita nela. Sem id, uma conta nova; com ele, entra de novo nessa conta.
   */
  login: {
    input: z.strictObject({ id: slugSchema.optional() }),
    output: z.strictObject({ id: slugSchema, url: z.url(), code: z.string().min(1) }),
  },
  /** Espera o login terminar: como a conta ficou. */
  finish: { input: byId, output: codeHostStatusSchema },
  /** Desiste do login (uma conta nova que ele criou some). */
  cancel: { input: byId, output: byId },
  /** Tira a conta desta máquina (a pasta dela, com o token, some). */
  remove: { input: byId, output: byId },
});

/** O que o servidor avisa das contas da hospedagem: `changed`, uma entrou, saiu ou desistiu do login. */
export const codeHostEvents = defineEvents('code-host', { changed: z.strictObject({}) });
