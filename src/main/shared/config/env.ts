import { z } from 'zod';

const schema = z.object({
  /** O servidor do renderer em desenvolvimento (o electron-vite define). */
  ELECTRON_RENDERER_URL: z.url().optional(),
});

export type Env = z.infer<typeof schema>;

/** As variáveis de ambiente do app, validadas: o único lugar que lê process.env (VERBO-S010). */
export function readEnv(source: Readonly<Record<string, string | undefined>> = process.env): Env {
  return schema.parse(source);
}

/** O ambiente do app, para os processos filhos (os adapters tiram dele o que não pode vazar). */
export function inheritedEnv(
  source: Readonly<Record<string, string | undefined>> = process.env,
): Readonly<Record<string, string | undefined>> {
  return { ...source };
}
