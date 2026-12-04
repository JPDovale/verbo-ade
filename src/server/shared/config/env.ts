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

/** Põe `folder` na frente do PATH do servidor, e assim no de todo processo que ele abre depois. */
export function prependPath(
  folder: string,
  target: Record<string, string | undefined> = process.env,
): void {
  target.PATH = entries(folder, target.PATH);
}

/**
 * Faz o zsh dos processos filhos ler os arquivos de `folder`; a pasta de antes (o `ZDOTDIR` da pessoa,
 * ou a casa dela) fica em `VERBO_ZDOTDIR`, de onde eles leem os dela.
 */
export function useZdotdir(
  folder: string,
  target: Record<string, string | undefined> = process.env,
): void {
  if (target.ZDOTDIR === folder) return;
  const own = target.ZDOTDIR ?? target.HOME;
  if (own !== undefined) target.VERBO_ZDOTDIR = own;
  target.ZDOTDIR = folder;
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
