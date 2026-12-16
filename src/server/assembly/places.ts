import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { join } from 'node:path';
import { adoptShellEnv, shellEnvArgs, type Env } from '../shared/config/env';
import { serverSocket } from './system';

/** O nome do app, que o Electron usa na pasta de dados (a privada fica dentro dela). */
const PRODUCT = 'Verbo ADE';

/** A pasta de dados do Electron (`app.getPath('userData')`) para este sistema, sem o Electron. */
function userData(env: Env): string {
  if (process.platform === 'darwin')
    return join(homedir(), 'Library', 'Application Support', PRODUCT);
  if (process.platform === 'win32')
    return join(env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'), PRODUCT);
  return join(env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), PRODUCT);
}

/**
 * As pastas do servidor: a de configuração (`~/.verbo-ade`, só o que pode ser versionado), a privada
 * (contas, credenciais, a chave do cofre) e o socket local, onde a interface desta máquina conecta.
 */
export function folders(env: Env): { config: string; secret: string; socket: string } {
  const secret = env.VERBO_PRIVATE_DIR ?? join(userData(env), 'private');
  return {
    config: env.VERBO_CONFIG_DIR ?? join(homedir(), '.verbo-ade'),
    secret,
    socket: serverSocket(secret),
  };
}

/**
 * As pastas do servidor existem antes de ele gravar nelas. Numa máquina sem o app (o servidor sem
 * interface) ninguém as criou: nascem só para o dono (0700), com as de cima que faltarem, porque a
 * privada guarda as credenciais e a de configuração, as conversas. Uma pasta que já existe fica com
 * as permissões que tem (a privada do app mora dentro da pasta de dados dele, que já é só do dono).
 */
export function prepareFolders(env: Env): void {
  const { config, secret } = folders(env);
  for (const folder of [secret, config]) {
    try {
      mkdirSync(folder, { recursive: true, mode: 0o700 });
    } catch (error) {
      // Quem for gravar nela diz por que não deu; aqui só fica o aviso de qual pasta faltou.
      const reason = error instanceof Error ? error.message : String(error);
      process.stderr.write(`Sem a pasta ${folder}: ${reason}\n`);
    }
  }
}

/** Um shell da conta que não é shell de verdade: sem ele, o ambiente fica o herdado. */
const NO_SHELL = /(?:nologin|false)$/;

/**
 * O ambiente do shell da pessoa, antes de montar o servidor: aberto pelo atalho da área de trabalho
 * ou como serviço do sistema, ele não herda o PATH que os arquivos do shell montam, e um `pnpm` do
 * asdf num setup de sandbox saía com 127. Um shell que demora ou falha deixa o ambiente herdado.
 */
export function adoptLoginShell(say: (line: string) => void): void {
  if (process.platform === 'win32') return;
  const { shell } = userInfo();
  if (!shell || NO_SHELL.test(shell)) return;
  // Um arquivo do shell que falha depois de o ambiente sair não o perde: vale o que foi impresso.
  const run = spawnSync(shell, shellEnvArgs(process.execPath), {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    timeout: 10_000,
  });
  const changed = adoptShellEnv(run.stdout ?? '');
  if (changed.length > 0) return say(`Ambiente do shell (${shell}): ${changed.join(', ')}`);
  if (run.error) process.stderr.write(`Sem o ambiente do shell (${shell}): ${run.error.message}\n`);
}
