import { z } from 'zod';

const schema = z.object({
  /** Outra pasta privada (contas, credenciais, a chave do cofre e o socket local). */
  VERBO_PRIVATE_DIR: z.string().min(1).optional(),
  /** Outra pasta de configuração (no lugar de `~/.verbo-ade`). */
  VERBO_CONFIG_DIR: z.string().min(1).optional(),
  /** Onde o Electron guarda os dados do app no Linux (o padrão é `~/.config`). */
  XDG_CONFIG_HOME: z.string().min(1).optional(),
  /** Onde o Electron guarda os dados do app no Windows. */
  APPDATA: z.string().min(1).optional(),
  /** O AppImage de onde o app roda (o próprio AppImage define). */
  APPIMAGE: z.string().min(1).optional(),
  /** O servidor está rodando no binário do Electron, em modo Node. */
  ELECTRON_RUN_AS_NODE: z.string().optional(),
});

export type Env = z.infer<typeof schema>;

/** As variáveis de ambiente do servidor, validadas: o único lugar que lê process.env (VERBO-S010). */
export function readEnv(source: Readonly<Record<string, string | undefined>> = process.env): Env {
  return schema.parse(source);
}

/** O ambiente do servidor, para os processos filhos (os adapters tiram dele o que não pode vazar). */
export function inheritedEnv(
  source: Readonly<Record<string, string | undefined>> = process.env,
): Readonly<Record<string, string | undefined>> {
  return { ...source };
}
