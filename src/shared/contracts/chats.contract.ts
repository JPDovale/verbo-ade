import { z } from 'zod';
import { sandboxChoiceSchema } from '../schemas/chat.schema';
import { runtimeSchema, slugSchema } from '../schemas/agent.schema';
import {
  answerSchema,
  chatEventSchema,
  chatIdSchema,
  chatPathSchema,
  chatSchema,
  imageInputSchema,
  mediaTypeSchema,
  partialSchema,
  pendingSchema,
  subjectSchema,
} from '../schemas/chat.schema';
import { projectPathSchema } from '../schemas/project.schema';
import { findingSchema } from '../schemas/settings.schema';
import { defineContract } from '../kernel/contract';

const byId = z.strictObject({ id: chatIdSchema });

/**
 * Os chats (livres, com um agente ou com uma sala), guardados em `~/.verbo-ade/chats/<id>/`. O `send` espera o turno
 * inteiro; enquanto ele roda, cada evento já está no histórico, e o `history` mostra o que chegou.
 */
export const chatsContract = defineContract('chats', {
  list: {
    input: z.strictObject({}),
    output: z.strictObject({ chats: z.array(chatSchema), invalid: z.array(findingSchema) }),
  },
  /**
   * Um chat novo: como ele roda (provedor, modelo, esforço e permissões) e a conta, do mesmo
   * provedor; o título nasce da primeira mensagem. Com `project`, o chat trabalha na pasta dele;
   * com `sandbox`, na cópia de um sandbox do projeto, a de um que existe ou a de um novo.
   */
  create: {
    input: z.strictObject({
      connection: slugSchema,
      runtime: runtimeSchema,
      project: projectPathSchema.optional(),
      sandbox: sandboxChoiceSchema.optional(),
    }),
    output: chatSchema,
  },
  /**
   * Chama uma conversa com um agente ou uma sala: um chat novo que roda como o agente (numa sala, o
   * líder, que delega como o fluxo dela prevê), na conta ligada a ele. Com `project`, o agente ou
   * a sala é o do projeto, com o runtime que a pessoa escolheu, e o chat trabalha na pasta dele.
   */
  call: {
    input: z.strictObject({ subject: subjectSchema, project: projectPathSchema.optional() }),
    output: chatSchema,
  },
  /**
   * O chat, o histórico inteiro, a conta que ele usa nesta máquina, se há um turno rodando, o texto
   * que está chegando nele (ainda não gravado) e o pedido que espera a pessoa responder.
   */
  history: {
    input: byId,
    output: z.strictObject({
      chat: chatSchema,
      events: z.array(chatEventSchema),
      connection: slugSchema.nullable(),
      running: z.boolean(),
      partial: partialSchema.nullable(),
      pending: pendingSchema.nullable(),
    }),
  },
  /** Responde o pedido que o turno fez (`answered: false` quando ele não espera mais). */
  answer: {
    input: z.strictObject({ id: chatIdSchema, ask: z.string().min(1), answer: answerSchema }),
    output: z.strictObject({ id: chatIdSchema, answered: z.boolean() }),
  },
  /**
   * O que os chats estão fazendo agora: os que respondem, os que esperam a pessoa e os que terminaram
   * sem ela ver.
   */
  activity: {
    input: z.strictObject({}),
    output: z.strictObject({
      working: z.array(chatIdSchema),
      asking: z.array(chatIdSchema),
      unread: z.array(chatIdSchema),
    }),
  },
  /** A pessoa viu o chat: ele deixa de ser não lido (`seen: false` quando já era lido). */
  seen: { input: byId, output: z.strictObject({ id: chatIdSchema, seen: z.boolean() }) },
  /**
   * Manda uma mensagem e espera o turno terminar. Com `runtime` e `connection`, o chat passa a rodar
   * assim (outro modelo, esforço, permissões, até outro provedor, que começa uma sessão nova) a
   * partir desta mensagem.
   */
  send: {
    input: z.strictObject({
      id: chatIdSchema,
      text: z.string(),
      images: z.array(imageInputSchema).max(8),
      runtime: runtimeSchema.optional(),
      connection: slugSchema.optional(),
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
