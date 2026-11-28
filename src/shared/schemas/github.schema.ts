import { z } from 'zod';
import { slugSchema } from './agent.schema';

/**
 * Uma conta do GitHub conectada nesta máquina: o id (a pasta dela, que o `gh` usa como
 * `GH_CONFIG_DIR`) e o login do GitHub. Nunca guarda o token: ele fica na pasta da conta, como o
 * `gh` o grava.
 */
export const githubAccountSchema = z.strictObject({
  id: slugSchema,
  login: z.string().min(1),
});

/** `github.yaml`, na pasta privada: as contas do GitHub desta máquina. */
export const githubFileSchema = z.strictObject({
  version: z.literal(1),
  accounts: z.array(githubAccountSchema),
});

/** Como a conta ficou depois do login: se entrou, quem é (o login) e uma explicação. */
export const githubStatusSchema = z.strictObject({
  id: slugSchema,
  signedIn: z.boolean(),
  login: z.string().nullable(),
  detail: z.string(),
});

export type GithubAccount = z.infer<typeof githubAccountSchema>;
export type GithubStatus = z.infer<typeof githubStatusSchema>;
