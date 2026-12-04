import { z } from 'zod';
import { slugSchema } from './agent.schema';

/** Uma versão da spec de uma execução: o número, quando, o chat (e o agente) que a gravou e o que mudou. */
export const specVersionSchema = z.strictObject({
  version: z.number().int().min(1),
  /** Quando foi gravada (ISO 8601). */
  at: z.string().min(1),
  chat: slugSchema,
  agent: slugSchema.optional(),
  /** O que mudou desde a versão anterior (o que a triagem pediu para ajustar, por exemplo). */
  note: z.string().min(1).optional(),
});

export type SpecVersion = z.infer<typeof specVersionSchema>;

/**
 * A spec de uma execução: a raiz dela (o chat do agente que recebeu a tarefa, de onde os outros
 * descendem), o caminho estável da versão atual, o texto da versão pedida e todas as versões.
 */
export const executionSpecSchema = z.strictObject({
  root: slugSchema,
  path: z.string().min(1),
  version: z.number().int().min(1),
  text: z.string(),
  versions: z.array(specVersionSchema),
});

export type ExecutionSpec = z.infer<typeof executionSpecSchema>;
