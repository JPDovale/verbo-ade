import { z } from 'zod';
import { runtimeSchema, slugSchema } from '../schemas/agent.schema';
import {
  chatEventSchema,
  chatIdSchema,
  chatPathSchema,
  chatSchema,
  imageInputSchema,
  mediaTypeSchema,
} from '../schemas/chat.schema';
import { findingSchema } from '../schemas/settings.schema';
import { defineContract } from '../kernel/contract';

const byId = z.strictObject({ id: chatIdSchema });

/**
 * Os chats independentes (sem agente), guardados em `~/.imago/chats/<id>/`. O `send` espera o turno
 * inteiro; enquanto ele roda, cada evento já está no histórico, e o `history` mostra o que chegou.
 */
export const chatsContract = defineContract('chats', {
  list: {
    input: z.strictObject({}),
    output: z.strictObject({ chats: z.array(chatSchema), invalid: z.array(findingSchema) }),
  },
  /**
   * Um chat novo: como ele roda (provedor, modelo, esforço e permissões) e a conta, do mesmo
   * provedor; o título nasce da primeira mensagem.
   */
  create: {
    input: z.strictObject({ connection: slugSchema, runtime: runtimeSchema }),
    output: chatSchema,
  },
  /** O chat, o histórico inteiro, a conta que ele usa nesta máquina e se há um turno rodando. */
  history: {
    input: byId,
    output: z.strictObject({
      chat: chatSchema,
      events: z.array(chatEventSchema),
      connection: slugSchema.nullable(),
      running: z.boolean(),
    }),
  },
  /** Manda uma mensagem e espera o turno terminar. */
  send: {
    input: z.strictObject({
      id: chatIdSchema,
      text: z.string(),
      images: z.array(imageInputSchema).max(8),
    }),
    output: z.strictObject({ id: chatIdSchema, ok: z.boolean() }),
  },
  /** Interrompe o turno que está rodando (nada a fazer quando nenhum está). */
  stop: { input: byId, output: z.strictObject({ id: chatIdSchema, stopped: z.boolean() }) },
  remove: { input: byId, output: byId },
  /** Um arquivo do chat: uma imagem de `attachments/` ou a saída de um comando, de `outputs/`. */
  file: {
    input: z.strictObject({ id: chatIdSchema, path: chatPathSchema }),
    output: z.discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('image'), mediaType: mediaTypeSchema, data: z.string() }),
      z.strictObject({ kind: z.literal('text'), text: z.string() }),
    ]),
  },
});
