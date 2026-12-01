import { z } from 'zod';
import { defineContract } from '../kernel/contract';
import {
  metricsReportSchema,
  pullDetailsSchema,
  pullUrlSchema,
  pullViewSchema,
} from '../schemas/metrics.schema';
import { projectPathSchema } from '../schemas/project.schema';

export const metricsContract = defineContract('metrics', {
  report: { input: z.strictObject({ project: projectPathSchema }), output: metricsReportSchema },
  pulls: { input: z.strictObject({}), output: z.strictObject({ pulls: z.array(pullViewSchema) }) },
  /** O PR como o GitHub o vê agora (o cartão ao passar o mouse). */
  pull: { input: z.strictObject({ url: pullUrlSchema }), output: pullDetailsSchema },
});
