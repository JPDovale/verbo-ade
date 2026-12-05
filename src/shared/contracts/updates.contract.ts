import { z } from 'zod';
import { defineContract } from '../kernel/contract';
import { defineEvents } from '../kernel/events';
import { updateStateSchema } from '../schemas/update.schema';

/**
 * A atualização do próprio app: ele procura versões novas sozinho (ao abrir e de tempos em tempos)
 * e as baixa; a interface só lê em que pé isso está e reinicia o app para instalar.
 */
export const updatesContract = defineContract('updates', {
  state: { input: z.strictObject({}), output: updateStateSchema },
  /** Fecha o app, instala a versão baixada e o abre de novo (só com uma versão pronta). */
  install: { input: z.strictObject({}), output: z.strictObject({ restarting: z.boolean() }) },
});

/** O que o processo principal avisa da atualização: `changed`, ela andou (achou, baixou, falhou). */
export const updatesEvents = defineEvents('updates', { changed: z.strictObject({}) });
