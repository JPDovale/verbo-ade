import { z } from 'zod';
import { storedFile } from '../kernel/stored';
import { serverInfoSchema } from './wire.schema';

/**
 * `server.json` da pasta privada: o id e o nome do servidor. Os campos de antes (o acesso pela rede
 * e o TLS, que saíram) são ignorados na leitura, para um arquivo antigo continuar valendo.
 */
const hostFileSchema = z.object({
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
 * A versão de uma release do Verbo ADE (`1.2.3`, `1.2.3-beta.1`): vira o nome de uma pasta e parte
 * de uma URL, então nada além de dígitos, letras, `.` e `-`, sem `..`.
 */
export const releaseVersionSchema = z
  .string()
  .max(40)
  .regex(/^\d+\.\d+\.\d+(-(?!.*\.\.)[0-9A-Za-z.-]+)?$/, 'Use uma versão como 1.2.3.');

/** Por que a sincronização falhou. */
const upgradeErrorSchema = z.strictObject({
  code: z.enum(['not-found', 'download-failed', 'checksum-mismatch', 'install-failed']),
  message: z.string(),
});

/**
 * Como está a sincronização do servidor sem interface com uma versão: baixando o pacote (com os
 * bytes que chegaram e o tamanho, quando se sabe), conferindo, instalando, pronta (instalada,
 * esperando o reinício) ou falhou (com o motivo).
 */
export const upgradeSchema = z.strictObject({
  version: releaseVersionSchema,
  phase: z.enum(['downloading', 'verifying', 'installing', 'ready', 'failed']),
  received: z.number().int().nonnegative().nullable(),
  total: z.number().int().nonnegative().nullable(),
  error: upgradeErrorSchema.nullable(),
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
export type Upgrade = z.infer<typeof upgradeSchema>;
export type UpgradeError = z.infer<typeof upgradeErrorSchema>;

/** Os arquivos salvos deste domínio, cada um com as migrações das versões de antes (nenhuma ainda). */
export const hostFileStored = storedFile(hostFileSchema, 1, {});
