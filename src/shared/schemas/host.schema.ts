import { z } from 'zod';
import { storedFile } from '../kernel/stored';
import { serverInfoSchema } from './wire.schema';

/**
 * `server.json` da pasta privada: o id e o nome do servidor. Os campos de antes (o acesso pela rede
 * e o TLS, que saíram) são ignorados na leitura, para um arquivo antigo continuar valendo.
 */
export const hostFileSchema = z.object({
  version: z.literal(1),
  id: z.string().min(1),
  name: z.string().trim().min(1).max(80),
});

/** Como está o servidor: quem é e se tem turno rodando. */
export const hostStatusSchema = z.strictObject({
  server: serverInfoSchema,
  protocol: z.number().int(),
  busy: z.boolean(),
});

/**
 * Como subir o servidor de fora (o serviço do sistema): o executável, os argumentos e o ambiente.
 */
const commandSchema = z.strictObject({
  exec: z.string().min(1),
  args: z.array(z.string()),
  env: z.record(z.string(), z.string()),
});

/** Como a interface está com o servidor. */
const linkStateSchema = z.enum(['connected', 'connecting', 'offline', 'refused']);

export type HostFile = z.infer<typeof hostFileSchema>;
export type HostStatus = z.infer<typeof hostStatusSchema>;
export type LinkState = z.infer<typeof linkStateSchema>;
export type Command = z.infer<typeof commandSchema>;

/** Os arquivos salvos deste domínio, cada um com as migrações das versões de antes (nenhuma ainda). */
export const hostFileStored = storedFile(hostFileSchema, 1, {});
