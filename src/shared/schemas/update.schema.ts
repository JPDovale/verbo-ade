import { z } from 'zod';

/**
 * A atualização do app, vista por quem usa: `disabled` (este app não se atualiza sozinho: em
 * desenvolvimento, ou no Linux fora de um AppImage), `idle` (nada novo), `checking` (procurando),
 * `downloading` (achou e está baixando), `ready` (baixada: instala ao reiniciar) e `failed` (a
 * última procura falhou; a próxima tenta de novo).
 */
export const updateStateSchema = z.strictObject({
  status: z.enum(['disabled', 'idle', 'checking', 'downloading', 'ready', 'failed']),
  /** A versão que está rodando. */
  current: z.string().min(1),
  /** A versão nova (baixando ou pronta); `null` sem nenhuma. */
  version: z.string().min(1).nullable(),
  /** Quanto do download já veio, de 0 a 100; `null` fora de um download. */
  progress: z.number().min(0).max(100).nullable(),
  /** Por que a última procura falhou; `null` sem falha. */
  detail: z.string().nullable(),
});

export type UpdateState = z.infer<typeof updateStateSchema>;
