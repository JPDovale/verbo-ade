import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { tmpdir, userInfo } from 'node:os';
import { unpacked } from '../../shared/kernel/asar';
import { unixSocket, windowsPipe } from '../../shared/kernel/socket';
import type { DockerCliConfig } from '../shared/providers/containers/adapters/docker-cli.adapter';
import { LinuxProcAdapter } from '../shared/providers/process-tree/adapters/linux-proc.adapter';
import { MacosPsAdapter } from '../shared/providers/process-tree/adapters/macos-ps.adapter';
import { WindowsCimAdapter } from '../shared/providers/process-tree/adapters/windows-cim.adapter';
import type { ProcessTreeProvider } from '../shared/providers/process-tree/process-tree.provider';
import { FsAdapter } from '../shared/providers/documents/adapters/fs.adapter';
import { LinuxSystemdAdapter } from '../shared/providers/services/adapters/linux-systemd.adapter';
import { MacosLaunchdAdapter } from '../shared/providers/services/adapters/macos-launchd.adapter';
import { WindowsTaskAdapter } from '../shared/providers/services/adapters/windows-task.adapter';
import type { ServicesProvider } from '../shared/providers/services/services.provider';
import { LinuxFuseAdapter } from '../shared/providers/mounts/adapters/linux-fuse.adapter';
import { MacosBundleAdapter } from '../shared/providers/mounts/adapters/macos-bundle.adapter';
import { WindowsInstalledAdapter } from '../shared/providers/mounts/adapters/windows-installed.adapter';
import type { MountsProvider } from '../shared/providers/mounts/mounts.provider';

/** As contas sem shell de verdade (um usuário de serviço). */
const NO_SHELL = /(?:nologin|false)$/;

/** Quanto um comando curto do sistema (`ps`, `taskkill`, `systemctl`…) pode segurar o servidor. */
const SYSTEM_COMMAND_MS = 10_000;

/**
 * Roda um comando curto do sistema até o fim, com prazo (lança quando ele falha ou passa do prazo).
 * É a única chamada síncrona de processo do servidor (VERBO-S026): fica na montagem, sempre com prazo.
 */
function runBriefly(file: string, args: readonly string[]): string {
  return execFileSync(file, args, {
    encoding: 'utf8',
    windowsHide: true,
    timeout: SYSTEM_COMMAND_MS,
  });
}

/** Os processos da máquina, pelo jeito do sistema dela (fora do macOS e do Windows, o `/proc`). */
function chooseTree(): ProcessTreeProvider {
  if (process.platform === 'win32')
    return new WindowsCimAdapter({
      powershell: 'powershell.exe',
      run: (file, args) => {
        runBriefly(file, args);
      },
    });
  if (process.platform === 'darwin') return new MacosPsAdapter(runBriefly);
  return new LinuxProcAdapter();
}

/** A tabela de processos desta máquina, uma só para quem mede e quem supervisiona. */
export const processTree = chooseTree();

/**
 * O interpretador de um script sem shebang (um eval): o `sh`, que no Windows vem com o Git. Com
 * shebang, vale o dele.
 */
export const scriptInterpreter = 'sh';

/** O serviço do sistema que sobe o servidor sozinho; `null` num sistema sem um. */
export function systemService(home: string): ServicesProvider | null {
  if (process.platform === 'linux')
    return new LinuxSystemdAdapter({
      home,
      user: userInfo().username,
      files: new FsAdapter(home),
      run: runBriefly,
    });
  if (process.platform === 'darwin')
    return new MacosLaunchdAdapter({
      home,
      uid: userInfo().uid,
      files: new FsAdapter(home),
      run: runBriefly,
    });
  if (process.platform === 'win32')
    return new WindowsTaskAdapter({ interpreter: 'cmd', run: runBriefly });
  return null;
}

/** Se a pasta de uma montagem responde: a de uma montagem morta dá `ENOTCONN` (outro erro não é morte). */
function answers(path: string): boolean {
  try {
    readdirSync(path);
    return true;
  } catch (error) {
    return !(error instanceof Error && 'code' in error && error.code === 'ENOTCONN');
  }
}

/**
 * As montagens que o app deixa no sistema, pelo jeito dele: no Linux, as deste AppImage (`fuse.<nome
 * do arquivo>`); `null` no Linux fora de um AppImage (em desenvolvimento), que não monta nada.
 */
export function appMounts(appImage: string | undefined): MountsProvider | null {
  if (process.platform === 'darwin') return new MacosBundleAdapter();
  if (process.platform === 'win32') return new WindowsInstalledAdapter();
  if (appImage === undefined) return null;
  return new LinuxFuseAdapter({
    type: `fuse.${basename(appImage)}`,
    mountinfo: () => readFileSync('/proc/self/mountinfo', 'utf8'),
    alive: answers,
    run: runBriefly,
  });
}

/** O shell padrão da conta (o do `passwd`); `null` onde o sistema não diz. */
function accountShell(): string | null {
  try {
    return userInfo().shell;
  } catch {
    return null;
  }
}

/**
 * O shell dos terminais: no Windows o `COMSPEC` (senão o PowerShell); nos outros, o da conta (um
 * serviço do sistema nem sempre tem `SHELL`), senão a variável, senão o `sh`.
 */
export function terminalShell(env: Readonly<Record<string, string | undefined>>): string {
  if (process.platform === 'win32') return env.COMSPEC ?? 'powershell.exe';
  const account = accountShell();
  if (account && !NO_SHELL.test(account)) return account;
  return env.SHELL ?? '/bin/sh';
}

/**
 * Onde o servidor desta máquina atende a interface: um pipe com o nome do usuário no Windows; nos
 * outros, o socket na pasta privada (a interface calcula do mesmo jeito).
 */
export function serverSocket(secret: string): string {
  const { username, uid } = userInfo();
  if (process.platform === 'win32') return windowsPipe(username);
  return unixSocket({ secret, tmp: tmpdir(), uid });
}

/**
 * Os containers desta máquina (os dos sandboxes, e a raiz dos dados que o disco da máquina lê): o
 * launcher `docker` deste sistema (estático, em resources/bin), que vai à frente no PATH do sandbox e
 * repassa cada comando a este servidor (`containers`), rodado pelo mesmo binário. O servidor sai num
 * arquivo só (out/main/server.js), dois níveis abaixo da raiz.
 */
export function containersConfig(): DockerCliConfig {
  const system = process.platform === 'win32' ? 'windows' : 'posix';
  return {
    launchers: unpacked(join(import.meta.dirname, '..', '..', 'resources', 'bin', system)),
    runtime: process.execPath,
    entry: join(import.meta.dirname, 'server.js'),
    files: (folder) => new FsAdapter(folder),
  };
}
