import { z } from 'zod';
import { storedFile } from '../kernel/stored';
import { slugSchema } from './agent.schema';

/**
 * A hospedagem do código desta máquina como o adapter dela a declara: o id (que nomeia também os
 * arquivos dela na pasta privada e o começo do id de cada conta), o nome que a interface mostra e o
 * servidor MCP que ela oferece (`null`: nenhum). O resto do app lê daqui, nunca escreve o nome dela.
 */
export const codeHostSchema = z.strictObject({
  id: slugSchema,
  label: z.string().min(1),
  mcp: z.url().nullable(),
});

/**
 * Uma conta da hospedagem conectada nesta máquina: o id (a pasta dela, onde a ferramenta da
 * hospedagem guarda o login) e o login da pessoa lá. Nunca guarda o token: ele fica na pasta da
 * conta, como a ferramenta o grava.
 */
export const codeHostAccountSchema = z.strictObject({
  id: slugSchema,
  login: z.string().min(1),
});

/** `<id da hospedagem>.yaml`, na pasta privada: as contas dela desta máquina. */
export const codeHostFileSchema = z.strictObject({
  version: z.literal(1),
  accounts: z.array(codeHostAccountSchema),
});

/** Como a conta ficou depois do login: se entrou, quem é (o login) e uma explicação. */
export const codeHostStatusSchema = z.strictObject({
  id: slugSchema,
  signedIn: z.boolean(),
  login: z.string().nullable(),
  detail: z.string(),
});

export type CodeHost = z.infer<typeof codeHostSchema>;
export type CodeHostAccount = z.infer<typeof codeHostAccountSchema>;
export type CodeHostStatus = z.infer<typeof codeHostStatusSchema>;

/** Os arquivos salvos deste domínio, cada um com as migrações das versões de antes (nenhuma ainda). */
export const codeHostFileStored = storedFile(codeHostFileSchema, 1, {});
