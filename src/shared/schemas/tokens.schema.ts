import { z } from 'zod';
import { providerSchema } from './connection.schema';

const count = z.number().int().nonnegative();

/** O consumo de um turno como o provedor informa: a entrada (com o cache) e a saída. */
const tokensSchema = z.strictObject({
  input: z.strictObject({ total: count, cacheRead: count, cacheWrite: count.nullable() }),
  output: count,
});
export type Tokens = z.infer<typeof tokensSchema>;

/**
 * Um turno gravado no uso desta máquina (uma linha de `usage/tokens/AAAA-MM.jsonl`, na pasta
 * privada): quando, por qual conta, de qual agente, modelo e projeto, e os tokens dele.
 */
export const tokensEntrySchema = z.strictObject({
  at: z.iso.datetime(),
  connection: z.string().min(1),
  provider: providerSchema,
  label: z.string().min(1),
  /** O agente do chat (sem ele, um chat livre com o modelo ou uma sala). */
  agent: z.string().min(1).nullable(),
  model: z.string().min(1).nullable(),
  project: z.string().min(1).nullable(),
  tokens: tokensSchema,
});
export type TokensEntry = z.infer<typeof tokensEntrySchema>;

/** Os tokens somados: a entrada inteira (com o cache), o que dela veio do cache, o cache escrito e a saída. */
const tokenCountSchema = z.strictObject({
  input: count,
  cacheRead: count,
  cacheWrite: count,
  output: count,
});
export type TokenCount = z.infer<typeof tokenCountSchema>;

/** Uma fatia do uso (uma conta, um agente, um modelo ou um projeto) e o que ela gastou. */
const sliceSchema = z.strictObject({
  key: z.string(),
  label: z.string(),
  tokens: tokenCountSchema,
});
export type TokensSlice = z.infer<typeof sliceSchema>;

/**
 * O uso de tokens desta máquina num período: cada dia (no fuso de quem pede) com o total de cada
 * conta, e as fatias por conta, agente, modelo e projeto, da que mais gastou à que menos.
 */
export const tokensSummarySchema = z.strictObject({
  total: tokenCountSchema,
  days: z.array(
    z.strictObject({
      day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      accounts: z.array(sliceSchema),
    }),
  ),
  accounts: z.array(sliceSchema.extend({ provider: providerSchema })),
  agents: z.array(sliceSchema),
  models: z.array(sliceSchema),
  projects: z.array(sliceSchema),
});
export type TokensSummary = z.infer<typeof tokensSummarySchema>;
