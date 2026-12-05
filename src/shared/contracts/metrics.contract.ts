import { z } from 'zod';
import { defineContract } from '../kernel/contract';
import { defineEvents } from '../kernel/events';
import {
  metricsReportSchema,
  metricsSummarySchema,
  pullDetailsSchema,
  pullUrlSchema,
  pullViewSchema,
} from '../schemas/metrics.schema';
import { projectPathSchema } from '../schemas/project.schema';

export const metricsContract = defineContract('metrics', {
  report: { input: z.strictObject({ project: projectPathSchema }), output: metricsReportSchema },
  /**
   * As métricas do projeto já apuradas para a janela: o calendário e as semanas no fuso de quem
   * pede (um nome da IANA), e o histórico até `limit` tarefas.
   */
  summary: {
    input: z.strictObject({
      project: projectPathSchema,
      timeZone: z.string().min(1).max(64),
      limit: z.number().int().min(1).max(10_000).optional(),
    }),
    output: metricsSummarySchema,
  },
  pulls: { input: z.strictObject({}), output: z.strictObject({ pulls: z.array(pullViewSchema) }) },
  /** O PR como o GitHub o vê agora (o cartão ao passar o mouse). */
  pull: { input: z.strictObject({ url: pullUrlSchema }), output: pullDetailsSchema },
});

/** O que o servidor avisa das métricas: `changed`, os registros ou os PRs observados mudaram. */
export const metricsEvents = defineEvents('metrics', { changed: z.strictObject({}) });
