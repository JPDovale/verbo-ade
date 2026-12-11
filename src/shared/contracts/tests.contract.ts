import { z } from 'zod';
import { machineOccupancySchema } from '../schemas/machine.schema';
import { projectPathSchema } from '../schemas/project.schema';
import { suiteSchema, testRunSchema } from '../schemas/sandbox.schema';
import { defineContract } from '../kernel/contract';
import { defineEvents } from '../kernel/events';

const byId = z.strictObject({ id: testRunSchema.shape.id });

/** Uma execução da fila, com as baterias que falharam (ou estouraram o prazo) já contadas. */
const queuedRunSchema = testRunSchema.extend({ failed: z.number().int().min(0) });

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
      /**
       * Quantas de cada filtro do quadro há entre todas (não só as `limit` primeiras): andando,
       * falharam, pedidas pela pessoa e pedidas por agentes.
       */
      counts: z
        .strictObject({
          live: z.number().int().min(0),
          failed: z.number().int().min(0),
          mine: z.number().int().min(0),
          agents: z.number().int().min(0),
        })
        .optional(),
    }),
  },
  /**
   * O que falta testar no projeto, pronto para mostrar: as que rodam (pela vaga), as que esperam (na
   * ordem da fila) e como vão as baterias delas (as que passaram, as que falharam ou estouraram o
   * prazo, e as que ainda vão rodar).
   */
  queue: {
    input: z.strictObject({ project: projectPathSchema }),
    output: z.strictObject({
      running: z.array(queuedRunSchema),
      queued: z.array(queuedRunSchema),
      suites: z.strictObject({
        passed: z.number().int().min(0),
        failed: z.number().int().min(0),
        pending: z.number().int().min(0),
      }),
    }),
  },
  /**
   * Quanto o limite de testes da máquina está ocupado, somando todos os projetos: as execuções que
   * rodam numa vaga (a do cache não ocupa uma) e as que esperam na fila.
   */
  occupancy: { input: z.strictObject({}), output: machineOccupancySchema },
  /** Pede testes do código da pasta como está agora (sem baterias, todas). */
  run: {
    input: z.strictObject({ source: projectPathSchema, suites: z.array(z.string().min(1)) }),
    output: testRunSchema,
  },
  /** Cancela uma execução (na fila, ou a bateria que roda). */
  cancel: { input: byId, output: testRunSchema },
  /**
   * A saída de uma execução (a de agora, se ela roda); `colored`, com as cores do terminal. Com
   * `from`, só o que veio depois, como no `sandboxes.log`: o texto vai de `start` a `next`.
   */
  log: {
    input: byId.extend({
      colored: z.boolean().optional(),
      from: z.number().int().min(0).optional(),
    }),
    output: z.strictObject({
      text: z.string(),
      start: z.number().int().min(0),
      next: z.number().int().min(0),
    }),
  },
});

/**
 * O que o servidor avisa da fila de testes: `changed`, uma execução do projeto mudou (pedida,
 * andou na fila, uma bateria terminou, acabou ou foi cancelada); `wrote`, a execução escreveu.
 */
export const testsEvents = defineEvents('tests', {
  changed: z.strictObject({ project: projectPathSchema, id: testRunSchema.shape.id }),
  wrote: byId,
});
