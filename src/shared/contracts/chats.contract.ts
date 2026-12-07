import { z } from 'zod';
import { worktreeChoiceSchema } from '../schemas/chat.schema';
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
import { executionSpecSchema } from '../schemas/spec.schema';
import { findingSchema } from '../schemas/settings.schema';
import { defineContract } from '../kernel/contract';
import { defineEvents } from '../kernel/events';

const byId = z.strictObject({ id: chatIdSchema });

/**
 * Os chats (livres, com um agente ou com uma sala), guardados em `~/.verbo-ade/chats/<id>/`. O `send` espera o turno
 * inteiro; enquanto ele roda, cada evento já está no histórico, e o `history` mostra o que chegou.
 */
export const chatsContract = defineContract('chats', {
  /** Os chats, o que não é um chat válido e as conversas da pessoa que iteram numa worktree. */
  list: {
    input: z.strictObject({}),
    output: z.strictObject({
      chats: z.array(chatSchema),
      invalid: z.array(findingSchema),
      iterating: z.array(chatIdSchema),
    }),
  },
  /**
   * Um chat novo: como ele roda (provedor, modelo, esforço e permissões) e a conta, do mesmo
   * provedor; o título nasce da primeira mensagem. Com `project`, o chat trabalha na pasta dele;
   * com `worktree`, numa worktree do projeto, uma que existe ou uma nova.
   */
  create: {
    input: z.strictObject({
      connection: slugSchema,
      runtime: runtimeSchema,
      project: projectPathSchema.optional(),
      worktree: worktreeChoiceSchema.optional(),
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
   * O chat, o histórico, a conta que ele usa nesta máquina, se há um turno rodando, o texto que está
   * chegando nele (ainda não gravado) e o pedido que espera a pessoa responder. Com `after` (quantos
   * eventos quem lê já tem), só os eventos dali em diante: `from` diz de que posição eles começam
   * (0 quando o histórico não continua o que quem lê tem, e ele vem inteiro).
   */
  history: {
    input: byId.extend({ after: z.number().int().min(0).optional() }),
    output: z.strictObject({
      chat: chatSchema,
      from: z.number().int().min(0),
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
      /** Entre os que esperam a pessoa, os que pedem uma aprovação (os outros, perguntas). */
      approving: z.array(chatIdSchema),
      unread: z.array(chatIdSchema),
    }),
  },
  /**
   * O estado de cada conversa, com os chats que trabalham para ela (os delegados e os subagentes),
   * do que mais pede a pessoa ao que menos: esperando uma aprovação, uma resposta, trabalhando,
   * abandonada, concluída, terminada sem ser vista, ou vista. Também se ela ou alguém dela trabalha ou
   * espera a pessoa, por que não dá para arquivá-la agora (nenhum motivo: dá) e quando foi a última
   * mensagem dela ou de quem trabalha para ela. A barra e a aba do chat só mostram.
   */
  statuses: {
    input: z.strictObject({}),
    output: z.strictObject({
      chats: z.array(
        z.strictObject({
          id: chatIdSchema,
          status: z.enum([
            'approval',
            'question',
            'working',
            'abandoned',
            'concluded',
            'unread',
            'read',
          ]),
          busy: z.boolean(),
          blocked: z.enum(['busy', 'open-pull']).nullable(),
          lastAt: z.string().min(1),
        }),
      ),
    }),
  },
  /**
   * Arquiva (ou desarquiva) o chat e os que ele delegou: some da barra, sem mexer nas métricas. Uma
   * tarefa com PR aberto (ainda sem merge) ou com um turno rodando não é arquivada.
   */
  archive: {
    input: z.strictObject({ id: chatIdSchema, archived: z.boolean() }),
    output: z.strictObject({ id: chatIdSchema, archived: z.boolean() }),
  },
  /**
   * Abandona a tarefa do chat (ou a retoma): ela fica encerrada sem seguir adiante, e o que ainda
   * roda nela, nele ou nos que ele delegou, é interrompido. Uma mensagem nova também a retoma.
   */
  abandon: {
    input: z.strictObject({ id: chatIdSchema, abandoned: z.boolean() }),
    output: z.strictObject({ id: chatIdSchema, abandoned: z.boolean() }),
  },
  /**
   * Marca (ou desmarca) a tarefa de iteração do chat como concluída: o PR aberto não a encerra, a
   * pessoa é quem diz. A próxima mensagem começa uma tarefa nova.
   */
  conclude: {
    input: z.strictObject({ id: chatIdSchema, concluded: z.boolean() }),
    output: z.strictObject({ id: chatIdSchema, concluded: z.boolean() }),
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
  /**
   * Leva uma mensagem ao turno que está rodando, sem esperar ele terminar: ela entra no histórico e o
   * agente a recebe entre um passo e outro. Sem turno rodando (ou num que já termina), o erro.
   */
  steer: {
    input: z.strictObject({
      id: chatIdSchema,
      text: z.string(),
      images: z.array(imageInputSchema).max(8),
    }),
    output: byId,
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
  /**
   * A spec da execução do chat (a do agente que recebeu a tarefa, que vale para todos os que ele
   * chamou): a versão pedida (sem `version`, a atual) e todas as versões; `null` sem spec.
   */
  spec: {
    input: z.strictObject({ id: chatIdSchema, version: z.number().int().min(1).optional() }),
    output: executionSpecSchema.nullable(),
  },
});

/**
 * O que o servidor avisa dos chats: `changed`, o chat mudou (o `chat.md`, um turno começou ou
 * acabou, um pedido chegou ou foi respondido, foi visto ou apagado); `recorded`, o histórico andou
 * (um evento gravado, o texto chegando); `specified`, a spec de uma execução ganhou versão (o id é
 * o da raiz).
 */
export const chatsEvents = defineEvents('chats', {
  changed: byId,
  recorded: byId,
  specified: byId,
});
