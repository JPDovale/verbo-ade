import { z } from 'zod';

const schema = z.object({
  /** O servidor do renderer em desenvolvimento (o electron-vite define). */
  ELECTRON_RENDERER_URL: z.url().optional(),
  /** O AppImage de onde o app roda (o próprio AppImage define, no Linux). */
  APPIMAGE: z.string().min(1).optional(),
  /**
   * Posta por quem integra o AppImage ao sistema (Gear Lever, AppImageLauncher) no atalho que abre o
   * app: o menu já tem o atalho dele.
   */
  DESKTOPINTEGRATION: z.string().min(1).optional(),
  /** A pasta de dados do usuário no Linux, quando não é `~/.local/share`. */
  XDG_DATA_HOME: z.string().min(1).optional(),
  /**
   * A pasta de dados do Electron (`userData`) no lugar da do sistema: a privada (contas, cofre e o
   * socket do servidor) fica dentro dela. Um app subido num sandbox a aponta para uma pasta só dele,
   * para nunca falar com o servidor desta máquina.
   */
  VERBO_USER_DATA: z.string().min(1).optional(),
});

export type Env = z.infer<typeof schema>;

/** As variáveis de ambiente do app, validadas: o único lugar que lê process.env (VERBO-S010). */
export function readEnv(source: Readonly<Record<string, string | undefined>> = process.env): Env {
  return schema.parse(source);
}

/**
 * O ambiente do servidor que o app sobe: o do app, com a pasta privada dele (o servidor roda sem o
 * Electron e não sabe onde o Electron guarda os dados).
 */
export function launchEnv(
  secret: string,
  source: Readonly<Record<string, string | undefined>> = process.env,
): Readonly<Record<string, string | undefined>> {
  return { ...source, VERBO_PRIVATE_DIR: secret };
}
