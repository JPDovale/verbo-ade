import { z } from 'zod';
import { storedFile } from '../kernel/stored';
import { slugSchema } from './agent.schema';
import { harnessIdSchema } from './harness.schema';

/** O harness de agentes de uma conta: o id de um dos adapters que a montagem registra. */
export const providerSchema = harnessIdSchema;

/**
 * Uma conta conectada. Nunca guarda a credencial: o login por assinatura fica na pasta isolada da
 * conta, e a API key, criptografada pelo chaveiro do sistema.
 */
export const connectionSchema = z.strictObject({
  id: slugSchema,
  provider: providerSchema,
  label: z.string().min(1),
  auth: z.enum(['subscription', 'api-key']),
});

/** `connections.yaml`, na pasta privada: as contas desta máquina. */
export const connectionsFileSchema = z.strictObject({
  version: z.literal(1),
  connections: z.array(connectionSchema),
});

/** `bindings.yaml`, na pasta privada: qual conta cada agente usa nesta máquina. */
export const bindingsFileSchema = z.strictObject({
  version: z.literal(1),
  agents: z.record(slugSchema, slugSchema),
});

/**
 * Uma janela de uso do plano de uma conta: qual (a de 5 horas, a semanal, a de um modelo), quanto já
 * foi usado (0 a 100) e quando ela recomeça (ISO 8601).
 */
const quotaWindowSchema = z.strictObject({
  kind: z.enum(['session', 'weekly', 'opus', 'sonnet', 'other']),
  used: z.number().min(0).max(100),
  resetsAt: z.string().min(1).optional(),
});

/**
 * Como está o uso de uma conta agora: tudo bem, perto do limite, no limite, ou sem como saber; o
 * plano, as janelas de uso e uma explicação, quando há.
 */
const quotaSchema = z.strictObject({
  status: z.enum(['ok', 'warning', 'limited', 'unknown']),
  plan: z.string().min(1).optional(),
  windows: z.array(quotaWindowSchema),
  detail: z.string().optional(),
});

/** O uso de uma conta desta máquina, com quem ela é. */
export const accountUsageSchema = quotaSchema.extend({
  connection: slugSchema,
  provider: providerSchema,
  label: z.string().min(1),
});

export type Provider = z.infer<typeof providerSchema>;
export type Quota = z.infer<typeof quotaSchema>;
export type QuotaWindow = z.infer<typeof quotaWindowSchema>;
export type AccountUsage = z.infer<typeof accountUsageSchema>;
export type Connection = z.infer<typeof connectionSchema>;

/** O ambiente isolado de uma conta: a pasta dela (a única que o CLI enxerga) e a API key, se houver. */
export interface AccountEnvironment {
  readonly home: string;
  readonly apiKey: string | undefined;
}

/** Se a conta está conectada, com a explicação do CLI e, quando ele diz, o e-mail da conta. */
export interface SignInStatus {
  readonly signedIn: boolean;
  readonly detail: string;
  readonly email?: string;
}

/** Uma pergunta para um agente: o texto e a pasta em que ele trabalha (a futura sandbox). */
export interface Question {
  readonly prompt: string;
  readonly cwd: string;
}

/** Os arquivos salvos deste domínio, cada um com as migrações das versões de antes (nenhuma ainda). */
export const connectionsFileStored = storedFile(connectionsFileSchema, 1, {});
export const bindingsFileStored = storedFile(bindingsFileSchema, 1, {});
