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
  /** Onde o AppImage está montado enquanto roda (o próprio AppImage define). */
  APPDIR: z.string().min(1).optional(),
  /** A pasta dos containers do sandbox de onde o launcher `docker` repassou um comando. */
  VERBO_CONTAINERS: z.string().min(1).optional(),
  /** O servidor está rodando no binário do Electron, em modo Node. */
  ELECTRON_RUN_AS_NODE: z.string().optional(),
  /** `1`: o servidor roda sem interface nesta máquina (o pacote só do servidor, numa máquina remota). */
  VERBO_HEADLESS: z.string().optional(),
  /**
   * A pasta `current` do pacote sem interface instalado (`~/.local/share/verbo-ade-server/current`),
   * posta pelo comando do pacote quando ele roda de lá: o serviço do sistema sobe o servidor por ela,
   * e a versão nova entra trocando para onde ela aponta.
   */
  VERBO_SERVER_HOME: z.string().min(1).optional(),
  /** Quanto um comando local do git pode levar (ms) antes de ser parado. */
  VERBO_GIT_TIMEOUT_MS: z.coerce.number().int().positive().optional(),
  /** O prazo máximo de um turno de agente (ms): passou dele, o turno é interrompido. */
  VERBO_TURN_TIMEOUT_MS: z.coerce.number().int().positive().optional(),
  /** Quanto um pedido de permissão espera num turno sem pessoa olhando (gatilho, fluxo) antes de ser recusado (ms). */
  VERBO_UNATTENDED_ASK_MS: z.coerce.number().int().positive().optional(),
  /** Quanto uma ferramenta do app ou a vez na fila de comandos pode segurar o turno (ms). */
  VERBO_LONG_WAIT_MS: z.coerce.number().int().positive().optional(),
});

export type Env = z.infer<typeof schema>;

/**
 * As variáveis de ambiente do servidor, validadas: o único lugar que lê process.env (VERBO-S010).
 * O `APPIMAGE` só vale para o servidor que roda de dentro dele (da montagem, o `APPDIR`): um servidor
 * de desenvolvimento subido de um terminal ou de um sandbox do app instalado herda as duas variáveis
 * sem rodar dele, e tomaria o serviço do sistema (o `ExecStart` dele) como seu.
 */
export function readEnv(
  source: Readonly<Record<string, string | undefined>> = process.env,
  execPath: string = process.execPath,
): Env {
  const env = schema.parse(source);
  if (env.APPIMAGE === undefined || inside(execPath, env.APPDIR)) return env;
  const { APPIMAGE: _inherited, ...own } = env;
  return own;
}

/**
 * O caminho absoluto sem `.`, `..`, barras repetidas nem a do fim, como o `path.resolve` do POSIX
 * deixaria, sem ler o disco: a config não importa módulos do Node (VERBO-S005), e por isso os links
 * simbólicos não são seguidos (o `realpath`). O AppImage põe no `APPDIR` a montagem que ele mesmo
 * criou, e o Node dá o `execPath` já resolvido: o que pode variar entre os dois é a escrita.
 */
function lexical(path: string): string {
  const parts = path.split('/').reduce<readonly string[]>((kept, part) => {
    if (part === '..') return kept.slice(0, -1);
    return part === '' || part === '.' ? kept : [...kept, part];
  }, []);
  return `/${parts.join('/')}`;
}

/** Se o executável está dentro da pasta (a montagem do AppImage), os dois caminhos absolutos. */
function inside(execPath: string, folder: string | undefined): boolean {
  if (folder === undefined || !folder.startsWith('/') || !execPath.startsWith('/')) return false;
  return lexical(execPath).startsWith(`${lexical(folder)}/`);
}

/**
 * O servidor sem interface (`VERBO_HEADLESS=1`): quem o usa é a interface de outra máquina, pelo
 * `ssh`. Sem microfone por perto, a transcrição (o modelo de fala e o addon nativo dele) não entra.
 */
export function isHeadless(env: Env): boolean {
  return env.VERBO_HEADLESS === '1';
}

/** O ambiente do servidor, para os processos filhos (os adapters tiram dele o que não pode vazar). */
export function inheritedEnv(
  source: Readonly<Record<string, string | undefined>> = process.env,
): Readonly<Record<string, string | undefined>> {
  return { ...source };
}

/** O que cerca o ambiente que o shell imprime: o resto da saída é o que os arquivos dele escrevem. */
const MARK = '__VERBO_SHELL_ENV__';

/** Do próprio shell que leu o ambiente, não da pessoa. */
const TRANSIENT = new Set(['PWD', 'OLDPWD', 'SHLVL', '_', 'ELECTRON_RUN_AS_NODE']);

function quotedForShell(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}

/**
 * Os argumentos que fazem o shell interativo de login da pessoa imprimir o ambiente: o PATH que os
 * arquivos dele montam (asdf, nvm, pnpm...), que o servidor não herda quando sobe pelo atalho da
 * área de trabalho ou como serviço. Quem imprime é o próprio Node do servidor (`node`), entre marcas.
 */
export function shellEnvArgs(node: string): readonly string[] {
  const print = `process.stdout.write("${MARK}"+JSON.stringify(process.env)+"${MARK}")`;
  return ['-ilc', `ELECTRON_RUN_AS_NODE=1 ${quotedForShell(node)} -e ${quotedForShell(print)}`];
}

/** As entradas de um PATH, na ordem, sem repetir nem vazias. */
function entries(...paths: readonly (string | undefined)[]): string {
  const all = paths.flatMap((path) => (path ?? '').split(':')).filter((entry) => entry !== '');
  return [...new Set(all)].join(':');
}

/** As variáveis que o shell imprimiu entre as marcas, sem as do próprio shell; nada, se não há. */
function printedEnv(output: string): readonly (readonly [string, string])[] {
  const start = output.indexOf(MARK);
  const end = output.lastIndexOf(MARK);
  if (start === -1 || end <= start) return [];
  try {
    const parsed: unknown = JSON.parse(output.slice(start + MARK.length, end));
    if (typeof parsed !== 'object' || parsed === null) return [];
    return Object.entries(parsed).filter(
      (pair): pair is [string, string] => typeof pair[1] === 'string' && !TRANSIENT.has(pair[0]),
    );
  } catch {
    return [];
  }
}

/**
 * Traz para o ambiente do servidor o que o shell da pessoa imprimiu: o PATH dele vem primeiro (com
 * as entradas que só o servidor tinha no fim), e as variáveis que o servidor não tem entram; as que
 * ele já tem ficam como estão. Devolve os nomes que mudaram; sem ambiente na saída, nada muda.
 */
export function adoptShellEnv(
  output: string,
  target: Record<string, string | undefined> = process.env,
): readonly string[] {
  return printedEnv(output).flatMap(([name, value]) => {
    const next = name === 'PATH' ? entries(value, target.PATH) : (target[name] ?? value);
    if (next === target[name]) return [];
    target[name] = next;
    return [name];
  });
}
