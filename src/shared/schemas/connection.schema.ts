import { z } from 'zod';
import { slugSchema } from './agent.schema';

/** Os provedores de agentes que o Imago conecta. */
export const providerSchema = z.enum(['claude-code', 'codex']);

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

export type Provider = z.infer<typeof providerSchema>;
export type Connection = z.infer<typeof connectionSchema>;

/** O ambiente isolado de uma conta: a pasta dela (a única que o CLI enxerga) e a API key, se houver. */
export interface AccountEnvironment {
  readonly home: string;
  readonly apiKey: string | undefined;
}

/** Se a conta está conectada, com a explicação do CLI. */
export interface SignInStatus {
  readonly signedIn: boolean;
  readonly detail: string;
}

/** Uma pergunta para um agente: o texto e a pasta em que ele trabalha (a futura sandbox). */
export interface Question {
  readonly prompt: string;
  readonly cwd: string;
}
