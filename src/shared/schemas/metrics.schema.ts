import { z } from 'zod';
import { storedFile } from '../kernel/stored';
import { slugSchema } from './agent.schema';
import { harnessIdSchema } from './harness.schema';
import { projectPathSchema } from './project.schema';

const at = z.iso.datetime();
const count = z.number().int().nonnegative();
/**
 * Um id das métricas: 32 caracteres hexadecimais. Os de 8 são os gravados de 5 a 7 de dezembro de
 * 2026, quando a execução nascia com o id curto do relógio do servidor: lidos, para não perder esses
 * registros; nenhum novo nasce assim.
 */
const id = z.string().regex(/^(?:[a-f0-9]{32}|[a-f0-9]{8})$/);
export const PULL_OBSERVATION_MS = 7 * 86_400_000;
export const pullUrlSchema = z
  .string()
  .regex(/^https:\/\/github\.com\/[\w-]+\/(?!\.{1,2}\/)[\w.-]+\/pull\/[1-9]\d*$/);

const tokensSchema = z.strictObject({
  input: z.strictObject({ total: count, cacheRead: count, cacheWrite: count.nullable() }),
  output: count,
});

export type Tokens = z.infer<typeof tokensSchema>;

const evals = z.strictObject({ passed: count, failed: count });
const call = z.strictObject({
  id: z.number().int().positive(),
  parentId: z.number().int().positive().nullable(),
  agent: slugSchema,
  provider: harnessIdSchema,
  model: z.string().nullable(),
  effort: z.string().nullable(),
  startedAt: at,
  finishedAt: at.nullable(),
  durationMs: count.nullable(),
  status: z.enum(['succeeded', 'failed', 'interrupted']).nullable(),
  turns: count,
  measuredTurns: count,
  tokens: tokensSchema.nullable(),
  evals: z.array(evals),
});

const humanInteractionsSchema = z.strictObject({ messages: count, answers: count });
export type HumanInteractions = z.infer<typeof humanInteractionsSchema>;

export const interactionIdsSchema = z.strictObject({ messages: z.array(id), answers: z.array(id) });
export type InteractionIds = z.infer<typeof interactionIdsSchema>;

const pull = z.strictObject({
  url: pullUrlSchema,
  callId: count,
  openedByAgent: z.boolean(),
  humanInteractionsBeforeOpen: humanInteractionsSchema.optional(),
});

const executionSchema = z.strictObject({
  version: z.literal(1),
  executionId: id,
  previousExecutionId: id.optional(),
  /**
   * A tarefa: o fluxo de agentes começado de uma conversa (tudo o que fica na sala dela, na barra),
   * com o id da primeira execução do fluxo. Os registros de antes dela não o têm.
   */
  taskId: id.optional(),
  /**
   * Como a execução anda: num fluxo de agentes (uma delegação, o padrão quando falta), numa
   * iteração, a pessoa conversando com o agente numa worktree, sem passar a um orquestrador (muitas
   * mensagens dela, por natureza), ou numa revisão, o agente revisando um PR que outro abriu (o
   * gatilho da fila dos pull requests): o PR revisado vem nos `pullRequests`, não aberto por ela.
   */
  mode: z.enum(['flow', 'iteration', 'review']).optional(),
  startedAt: at,
  finishedAt: at.nullable(),
  elapsedMs: count.nullable(),
  calls: z.array(call).min(1),
  pullRequests: z.array(pull),
});

/**
 * Um PR de uma tarefa, gravado no projeto assim que é aberto (um arquivo por PR, em
 * `metrics/tasks/<tarefa>/`): o PR conta para a tarefa mesmo aberto num turno que não virou execução.
 */
const taskPullSchema = z.strictObject({
  version: z.literal(1),
  taskId: id,
  url: pullUrlSchema,
  openedByAgent: z.boolean(),
  humanInteractionsBeforeOpen: humanInteractionsSchema.optional(),
});
export type TaskPull = z.infer<typeof taskPullSchema>;

export const pendingExecutionSchema = z.strictObject({
  project: projectPathSchema,
  execution: executionSchema,
  active: z.record(slugSchema, count),
  interactionIds: interactionIdsSchema.optional(),
});

export const humanTurnSchema = z.strictObject({
  interactions: interactionIdsSchema,
  executions: z.array(id),
});
export type HumanTurn = z.infer<typeof humanTurnSchema>;

const pullEventSchema = z.strictObject({
  version: z.literal(1),
  pullRequest: pullUrlSchema,
  at,
  kind: z.enum(['closed', 'reopened', 'merged', 'reverted', 'fixed', 'suspected-fix', 'observed']),
  evidence: z
    .string()
    .regex(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(?:pull\/[1-9]\d*|commit\/[a-f0-9]{40})$/),
});

const pullVerdictSchema = z.enum([
  'no-pr',
  'open',
  'closed',
  'observing',
  'needs-review',
  'accepted',
  'reverted',
  'fixed',
]);

export const chatPullSchema = z.strictObject({
  chat: slugSchema,
  project: projectPathSchema,
  url: pullUrlSchema,
  openedByAgent: z.boolean(),
  humanInteractionsBeforeOpen: humanInteractionsSchema.optional(),
});

/**
 * O PR de um chat como a barra e a seção lateral o mostram: o desfecho e as evidências dele (um
 * servidor de antes das evidências não as manda: ficam vazias).
 */
export const pullViewSchema = chatPullSchema.extend({
  verdict: pullVerdictSchema,
  events: z.array(pullEventSchema).default([]),
});

const reportedPullSchema = pull.extend({
  verdict: pullVerdictSchema,
  events: z.array(pullEventSchema),
});

const reportedExecutionSchema = executionSchema.extend({
  verdict: pullVerdictSchema,
  pullRequests: z.array(reportedPullSchema),
});

/**
 * Uma tarefa: o fluxo de agentes começado de uma conversa, com todas as execuções dele (as
 * delegações, mesmo depois de uma pausa, e as mensagens da pessoa a um agente do fluxo): o que fica
 * na sala dela, na barra. Registros antigos, sem a tarefa gravada, se juntam pela execução anterior.
 * A duração é a soma do tempo em que os agentes trabalharam, sem a espera pela pessoa entre uma
 * execução e outra; o desfecho é o pior dos PRs dela.
 */
const taskSchema = z.strictObject({
  taskId: id,
  /**
   * Fluxo, quando algum agente recebeu a tarefa por delegação; iteração, quando ela só andou na
   * conversa da pessoa com o agente numa worktree. As interações humanas de uma iteração não entram
   * nas dos fluxos automatizados. Revisão, quando um agente revisou um PR que outro abriu: o desfecho
   * dela é o do PR revisado, e ela não conta entre as tarefas (o PR já conta na tarefa que o abriu).
   */
  mode: z.enum(['flow', 'iteration', 'review']),
  startedAt: at,
  finishedAt: at.nullable(),
  elapsedMs: count.nullable(),
  verdict: pullVerdictSchema,
  /** Da mais velha à mais nova. */
  executions: z.array(reportedExecutionSchema).min(1),
  /** Os PRs da tarefa, um por link (o que o agente abriu vale mais que o que já existia). */
  pullRequests: z.array(reportedPullSchema.omit({ callId: true })),
});

/** O relatório de um projeto por tarefa: quantas de cada desfecho e as tarefas, da mais nova à mais velha. */
export const metricsReportSchema = z.strictObject({
  summary: z.partialRecord(pullVerdictSchema, count),
  tasks: z.array(taskSchema),
});

/** Quantas tarefas há de um desfecho. */
const verdictCountSchema = z.strictObject({ verdict: pullVerdictSchema, count });

/** Uma chamada do histórico, com as rodadas de avaliação que falharam já contadas. */
const summaryCallSchema = call.extend({ failedRounds: count });

const summaryExecutionSchema = reportedExecutionSchema.extend({
  calls: z.array(summaryCallSchema).min(1),
});

/** Uma tarefa do histórico: a do relatório, com quem a começou e quantas chamadas teve. */
const summaryTaskSchema = taskSchema.extend({
  /** O agente da primeira chamada (sem chamada, nenhum). */
  agent: slugSchema.nullable(),
  calls: count,
  executions: z.array(summaryExecutionSchema).min(1),
});

/**
 * As métricas de um projeto já apuradas, como a janela as mostra: o resumo dos desfechos, o
 * calendário das tarefas por dia (no fuso de quem pede), os PRs por semana, as interações humanas
 * por PR, os tokens por agente e uma página do histórico. O cliente só desenha.
 */
export const metricsSummarySchema = z.strictObject({
  overview: z.strictObject({
    total: count,
    /** Quantas de cada desfecho, na ordem da legenda (só os que aparecem). */
    verdicts: z.array(verdictCountSchema),
    /** As aceitas entre as que já têm desfecho verificado (aceitas, corrigidas e revertidas). */
    acceptance: z.number().min(0).max(1).nullable(),
    /** A mediana do tempo que os agentes trabalharam por tarefa. */
    medianMs: z.number().nonnegative().nullable(),
  }),
  /** Os dias do calendário, do mais velho a hoje: as últimas semanas inteiras, começando no domingo. */
  days: z.array(
    z.strictObject({
      day: z.iso.date(),
      /** Um instante dentro do dia (para escrever a data no idioma de quem lê). */
      at: z.number().int(),
      total: count,
      /** O tom do dia pela fração do dia mais cheio: 0 sem nada, de 1 a 4 com alguma coisa. */
      level: z.literal([0, 1, 2, 3, 4]),
      verdicts: z.array(verdictCountSchema),
    }),
  ),
  /** As últimas semanas, da mais velha à desta: os PRs abertos, mergeados e fechados sem merge. */
  weeks: z.strictObject({
    top: count,
    points: z.array(
      z.strictObject({ at: z.number().int(), opened: count, merged: count, closed: count }),
    ),
  }),
  /** As interações da pessoa até cada PR aberto por um agente nos fluxos (os mais recentes). */
  interactions: z.strictObject({
    /** Quantos PRs os agentes abriram nos fluxos (com ou sem a medição). */
    opened: count,
    top: count,
    pulls: z.array(
      z.strictObject({
        url: pullUrlSchema,
        number: z.number().int().positive(),
        agent: slugSchema.nullable(),
        taskId: id,
        messages: count,
        answers: count,
        verdict: pullVerdictSchema,
      }),
    ),
  }),
  /** Os tokens de cada agente e runtime, do que mais gastou ao que menos. */
  agents: z.array(
    z.strictObject({
      id: z.string().min(1),
      agent: slugSchema,
      runtime: z.string(),
      /** O mesmo agente aparece com outro runtime: o nome sozinho não o distingue. */
      repeated: z.boolean(),
      calls: count,
      failed: count,
      turns: count,
      measured: count,
      input: count,
      output: count,
      cacheRead: count,
      cacheWrite: count,
    }),
  ),
  /** Uma página do histórico, da tarefa mais nova à mais velha. */
  history: z.strictObject({
    total: count,
    /** A duração da tarefa mais longa de todas: a barra de cada uma se mede por ela. */
    longest: count,
    tasks: z.array(summaryTaskSchema),
  }),
});

export type MetricsSummary = z.infer<typeof metricsSummarySchema>;

/** Os checks do último commit de um PR, contados pelo jeito que terminaram (ou não). */
const checksSchema = z.strictObject({
  passed: count,
  failed: count,
  pending: count,
  skipped: count,
});

/**
 * O PR como o GitHub o vê agora: o título, o estado, quem abriu, as branches, o tamanho da mudança,
 * os checks do último commit e a revisão. É lido na hora, pela conta conectada que tiver acesso.
 */
export const pullDetailsSchema = z.strictObject({
  title: z.string(),
  state: z.enum(['open', 'closed', 'merged']),
  draft: z.boolean(),
  author: z.string().nullable(),
  head: z.string(),
  base: z.string(),
  additions: count,
  deletions: count,
  changedFiles: count,
  commits: count,
  comments: count,
  createdAt: at,
  checks: checksSchema,
  review: z.enum(['approved', 'changes-requested', 'commented', 'none']),
});

export type PullDetails = z.infer<typeof pullDetailsSchema>;
export type ChatPull = z.infer<typeof chatPullSchema>;
export type PullView = z.infer<typeof pullViewSchema>;
export type PullVerdict = z.infer<typeof pullVerdictSchema>;
export type MetricsReport = z.infer<typeof metricsReportSchema>;

export type Execution = z.infer<typeof executionSchema>;
export type TaskMode = NonNullable<Execution['mode']>;
export type PendingExecution = z.infer<typeof pendingExecutionSchema>;
export type PullEvent = z.infer<typeof pullEventSchema>;

/** O desfecho de um PR a partir das evidências já registradas. */
export function pullVerdict(events: readonly PullEvent[]): PullVerdict {
  const kinds = new Set(events.map((event) => event.kind));
  if (kinds.has('reverted')) return 'reverted';
  if (kinds.has('fixed')) return 'fixed';
  if (kinds.has('suspected-fix')) return 'needs-review';
  const merged = events.find(({ kind }) => kind === 'merged');
  if (merged) {
    const cutoff = Date.parse(merged.at) + PULL_OBSERVATION_MS;
    const observed = events.some(
      (event) => event.kind === 'observed' && Date.parse(event.at) >= cutoff,
    );
    return observed ? 'accepted' : 'observing';
  }
  const state = events.findLast(({ kind }) => kind === 'closed' || kind === 'reopened');
  return state?.kind === 'closed' ? 'closed' : 'open';
}

/** Os arquivos salvos deste domínio, cada um com as migrações das versões de antes (nenhuma ainda). */
export const executionStored = storedFile(executionSchema, 1, {});
export const taskPullStored = storedFile(taskPullSchema, 1, {});
export const pullEventStored = storedFile(pullEventSchema, 1, {});
