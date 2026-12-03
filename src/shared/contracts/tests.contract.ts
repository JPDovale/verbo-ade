import { z } from 'zod';
import { projectPathSchema } from '../schemas/project.schema';
import { suiteSchema, testRunSchema } from '../schemas/sandbox.schema';
import { defineContract } from '../kernel/contract';

const byId = z.strictObject({ id: testRunSchema.shape.id });

/**
 * A fila de testes: cada pedido testa a foto do código de uma pasta do projeto (a dele, a de um
 * sandbox, a worktree de um agente) numa vaga só dele, com portas e containers só dela; o
 * `parallel` dos testes da receita diz quantas rodam ao mesmo tempo, e o resto espera na fila.
 */
export const testsContract = defineContract('tests', {
  /**
   * As vagas e as baterias do projeto, e as execuções (da mais nova): as `limit` primeiras, e
   * quantas o projeto tem ao todo (todas ficam gravadas). Com `chats`, `sources` ou `branches`, só
   * as que um desses chats pediu, as do código de uma dessas pastas ou as de uma dessas branches, e o
   * total é o delas. Com `live`, só as que rodam ou esperam na fila.
   */
  list: {
    input: z.strictObject({
      project: projectPathSchema,
      limit: z.number().int().min(1).max(10_000).optional(),
      chats: z.array(z.string().min(1)).optional(),
      sources: z.array(projectPathSchema).optional(),
      branches: z.array(z.string().min(1)).optional(),
      /**
       * Desde quando (o começo da conversa): pastas e branches casam só com execuções a partir daí. Um
       * nome de branch volta a existir depois de apagado ou renomeado; o de outra tarefa não conta.
       */
      since: z.iso.datetime().optional(),
      /** Só as que ainda andam: rodando ou esperando na fila (o que falta testar). */
      live: z.boolean().optional(),
    }),
    output: z.strictObject({
      parallel: z.number().int().min(0),
      suites: z.array(suiteSchema),
      runs: z.array(testRunSchema),
      total: z.number().int().min(0),
    }),
  },
  /** Pede testes do código da pasta como está agora (sem baterias, todas). */
  run: {
    input: z.strictObject({ source: projectPathSchema, suites: z.array(z.string().min(1)) }),
    output: testRunSchema,
  },
  /** Cancela uma execução (na fila, ou a bateria que roda). */
  cancel: { input: byId, output: testRunSchema },
  /** A saída de uma execução (a de agora, se ela roda); `colored`, com as cores do terminal. */
  log: {
    input: byId.extend({ colored: z.boolean().optional() }),
    output: z.strictObject({ text: z.string() }),
  },
});
