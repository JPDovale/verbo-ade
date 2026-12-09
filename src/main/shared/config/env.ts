import { z } from 'zod';
import type { AppError } from '../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../shared/kernel/result';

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

/** O que o modo web do renderer (`pnpm dev:web`) usa: a porta da página e as pastas só dele. */
export interface WebEnv {
  /** A porta em que a página é servida, em 127.0.0.1. */
  readonly port: number;
  /** A pasta de dados no lugar da do Electron: a privada (e o socket do servidor) fica dentro dela. */
  readonly userData: string;
  /** A pasta de configuração do servidor, no lugar de `~/.verbo-ade`. */
  readonly config: string;
}

/** As variáveis que o modo web exige, na ordem em que a mensagem as cita. */
const WEB_VARIABLES = ['WEB_PORT', 'VERBO_USER_DATA', 'VERBO_CONFIG_DIR'] as const;

/** Um caminho absoluto (do Unix ou do Windows), sem as barras do fim. */
function absolute(path: string): string | undefined {
  if (!/^(?:\/|[A-Za-z]:[\\/])/.test(path)) return undefined;
  return path.replace(/(?<=.)[\\/]+$/, '');
}

/** Uma porta TCP (de 1 a 65535), só com dígitos. */
function portOf(text: string): number | undefined {
  const port = Number(text);
  return /^\d+$/.test(text) && port >= 1 && port <= 65_535 ? port : undefined;
}

function refused(message: string): Result<never, AppError> {
  return fail({ code: 'web-env', message: `Modo web (pnpm dev:web): ${message}` });
}

/**
 * As pastas do Verbo instalado nesta máquina (as padrão), que o modo web nunca usa: o servidor dele
 * roda os agentes, e falar com ele (ou tomar o lugar dele) o atrapalharia.
 */
function installed(home: string, source: Readonly<Record<string, string | undefined>>): string[] {
  return [
    `${home}/.verbo-ade`,
    `${source['XDG_CONFIG_HOME'] ?? `${home}/.config`}/Verbo ADE`,
    `${home}/Library/Application Support/Verbo ADE`,
  ];
}

/**
 * As variáveis do modo web, conferidas: a porta e as duas pastas são obrigatórias, absolutas e
 * nunca as do Verbo instalado (`home` é a pasta da pessoa). Sem elas o modo web não sobe: ele cairia
 * nas pastas reais e falaria com o servidor que roda os agentes desta máquina.
 */
export function readWebEnv(
  home: string,
  source: Readonly<Record<string, string | undefined>> = process.env,
): Result<WebEnv, AppError> {
  const value = (name: string): string => source[name] ?? '';
  const missing = WEB_VARIABLES.filter((name) => value(name) === '');
  if (missing.length > 0)
    return refused(
      `faltam ${missing.join(', ')} no ambiente. Ele exige ${WEB_VARIABLES.join(', ')}: a porta da página e as pastas só dele, para nunca usar as do Verbo instalado.`,
    );
  const port = portOf(value('WEB_PORT'));
  if (port === undefined)
    return refused(`WEB_PORT não é uma porta (de 1 a 65535): ${value('WEB_PORT')}.`);
  const userData = absolute(value('VERBO_USER_DATA'));
  const config = absolute(value('VERBO_CONFIG_DIR'));
  if (userData === undefined || config === undefined)
    return refused('VERBO_USER_DATA e VERBO_CONFIG_DIR precisam ser caminhos absolutos.');
  const taken = installed(home, source).find((folder) => folder === userData || folder === config);
  return taken === undefined
    ? ok({ port, userData, config })
    : refused(`${taken} é do Verbo instalado: use pastas só do modo web (as de um sandbox).`);
}
