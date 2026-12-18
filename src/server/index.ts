import { homedir } from 'node:os';
import { join } from 'node:path';
import { SANDBOX_FLAG } from '../shared/kernel/appimage';
import { thrown } from '../shared/kernel/log';
import { InstallService } from './modules/host/services/install.service';
import { RefreshService } from './modules/host/services/refresh.service';
import { UninstallService } from './modules/host/services/uninstall.service';
import { isHeadless, readEnv, type Env } from './shared/config/env';
import { PidFileAdapter } from './shared/providers/lock/adapters/pid-file.adapter';
import { NetAdapter } from './shared/providers/relay/adapters/net.adapter';
import { RelayProvider } from './shared/providers/relay/relay.provider';
import { ServicesProvider } from './shared/providers/services/services.provider';
import { agents } from './assembly/agents';
import { approvals } from './assembly/approvals';
import { foundations, type Base } from './assembly/base';
import { browser } from './assembly/browser';
import { chats } from './assembly/chats';
import { codeHost } from './assembly/code-host';
import { commands } from './assembly/commands';
import { connections } from './assembly/connections';
import { host } from './assembly/host';
import { machine } from './assembly/machine';
import { adoptLoginShell, folders, prepareFolders } from './assembly/places';
import { projects } from './assembly/projects';
import { remotes } from './assembly/remotes';
import { rooms } from './assembly/rooms';
import { relayContainers, sandboxes, supervision } from './assembly/sandboxes';
import { settings } from './assembly/settings';
import * as survival from './assembly/survival';
import { appMounts, systemService } from './assembly/system';
import { terminals } from './assembly/terminals';
import { tests } from './assembly/tests';
import { tokens } from './assembly/tokens';
import { transcription } from './assembly/transcription';
import { triggers } from './assembly/triggers';

/**
 * Toma o lock da pasta de configuração (`server.lock`, com o PID do dono) antes de mexer em qualquer
 * arquivo dela: um segundo processo não grava por cima. Sem ele, `needed` encerra; senão só avisa.
 */
function holdLock(env: Env, needed: boolean): boolean {
  const lock = new PidFileAdapter(join(folders(env).config, 'server.lock'));
  const held = lock.acquire();
  if (!held.ok && needed)
    fatal(held.error.message, held.error.code === 'locked' ? ServicesProvider.HELD_EXIT_CODE : 1);
  if (!held.ok) process.stderr.write(`${held.error.message} Só leitura: nada é gravado.\n`);
  if (held.ok) process.once('exit', () => lock.release());
  return held.ok;
}

/**
 * A montagem do servidor: a fábrica de cada módulo, chamada uma vez, na ordem do grafo dos módulos
 * (quem depende vem depois de quem ele usa), recebendo o que os outros expõem. Os módulos voltam na
 * ordem em que os trabalhos deles sobem. Sem interface nesta máquina (`headless`), a transcrição não
 * é montada: ninguém grava voz nela, e o modelo de fala e o addon nativo dele nunca são carregados.
 * Também por ela as conexões sabem que a interface é de outra máquina (o login não volta ao
 * `localhost` daqui).
 */
function assemble(base: Base, headless: boolean) {
  const linked = connections(base, headless);
  const known = agents(base, linked.exports);
  const owned = projects(base, known.exports, linked.exports);
  const hosted = codeHost(base);
  const usage = tokens(base);
  const approved = approvals(base, owned.exports);
  const viewer = browser(base);
  const computer = machine(base);
  // Um supervisor só, antes de quem o usa: os comandos em background e os sandboxes dividem o livro dele.
  const supervisor = supervision(base);
  const queue = commands(base, computer.exports, {
    supervisor,
    harnesses: linked.exports.runtimes,
  });
  const boxes = sandboxes(base, owned.exports, computer.exports, supervisor);
  const checks = tests(base, boxes.exports, {
    machine: computer.exports,
    definitions: known.exports.definitions,
    expose: approved.exports.expose,
    manifests: owned.exports.manifests,
  });
  const plans = rooms(base, known.exports);
  const talk = chats(base, {
    connections: linked.exports,
    agents: known.exports,
    rooms: plans.exports,
    projects: owned.exports,
    approvals: approved.exports,
    commands: queue.exports,
    tokens: usage.exports,
    sandboxes: boxes.exports,
    tests: checks.exports,
    browser: viewer.exports,
    codeHost: hosted.exports,
  });
  const scheduled = triggers(base, {
    agents: known.exports,
    projects: owned.exports,
    sandboxes: boxes.exports,
    chats: talk.exports,
    codeHost: hosted.exports,
  });
  const server = host(base, talk.exports);
  const modules = [
    checks,
    boxes,
    terminals(base, boxes.exports),
    talk,
    scheduled,
    usage,
    linked,
    known,
    owned,
    plans,
    approved,
    viewer,
    hosted,
    queue,
    settings(base, known.exports, linked.exports),
    server,
    computer,
    remotes(base),
    ...(headless ? [] : [transcription(base)]),
  ];
  return { modules, sandboxes: boxes.exports, host: server.exports };
}

/** O servidor: monta os módulos, atende os clientes no socket e sobe os trabalhos de fundo. */
async function serve(env: Env): Promise<void> {
  prepareFolders(env);
  holdLock(env, true);
  const base = foundations(env, say);
  survival.survive(process, base.log);
  // A impressão do código fica a de agora: depois de uma atualização, a interface vê a diferença.
  base.lifecycle.identity();
  const assembled = assemble(base, isHeadless(env));
  await survival.reapOrphans(assembled.sandboxes.supervisor, base.log);
  survival.reapMounts(appMounts(env.APPIMAGE), base.log);
  const services = systemService(homedir());
  survival.refreshService(services ? new RefreshService(services, base.lifecycle) : null, base.log);
  const handlers = assembled.modules.flatMap((module) => module.handlers);
  const jobs = assembled.modules.flatMap((module) => module.jobs);
  const { info, serve: serving } = assembled.host;
  const served = await serving.execute(handlers, { info: () => info.execute() }, base.socket);
  if (!served.ok) fatal(served.error.message);
  survival.note(base.log, 'server', `Verbo ADE server: ${served.value}`);
  const started = await Promise.all(jobs.map((job) => job.start()));
  survival.reportJobs(jobs, started, base.log);
  const stop = async (): Promise<void> => {
    await Promise.all(jobs.map((job) => job.stop()));
    await base.transport.close();
    process.exit(0);
  };
  survival.leaveOnSignals(process, stop, base.log);
}

function say(line: string): void {
  process.stdout.write(`${line}\n`);
}

/** O comando caiu com uma exceção: ela sai no stderr e o processo termina com erro. */
const died = (error: unknown): never => fatal(thrown(error));

function fatal(message: string, code = 1): never {
  process.stderr.write(`${message}\n`);
  process.exit(code);
}

function manageService(env: Env, command: 'install' | 'uninstall'): void {
  const services = systemService(homedir());
  if (services === null) fatal(`Sem serviço do sistema para ${process.platform}.`);
  if (command === 'install') prepareFolders(env);
  const result =
    command === 'install'
      ? new InstallService(services, foundations(env, say).lifecycle).execute()
      : new UninstallService(services).execute();
  if (!result.ok) fatal(result.error.message);
  say(`Serviço ${command === 'install' ? 'instalado' : 'removido'}: ${result.value}`);
}

/**
 * A ponte de uma interface de outra máquina até este servidor (o `ssh` de lá roda este comando
 * aqui): a entrada e a saída do processo ligadas ao socket local, e mais nada. Não toma o lock, não
 * monta módulo nem abre o cofre, e no stdout só vão os bytes do servidor (os avisos, no stderr).
 * Sai com 69 quando ninguém atende no socket e com 77 quando o socket não é deste usuário.
 */
async function pipe(env: Env): Promise<void> {
  // O socket tem de ser de quem roda o `pipe` (no Windows, com pipe nomeado, não há dono a conferir).
  const owner = process.getuid?.();
  const relay = new NetAdapter({ input: process.stdin, output: process.stdout, owner });
  const bridged = await relay.bridge(folders(env).socket);
  if (bridged.ok) process.exit(0);
  const untrusted = bridged.error.code === 'untrusted-socket';
  fatal(
    bridged.error.message,
    untrusted ? RelayProvider.UNTRUSTED_EXIT_CODE : RelayProvider.UNAVAILABLE_EXIT_CODE,
  );
}

/** A linha de comando: `serve` (o padrão), `install`, `uninstall`, `pipe` e `containers`. */
function main(): void {
  // O launcher dos sandboxes: os argumentos vão inteiros ao docker (até os que terminam em .js).
  if (process.argv[2] === 'containers')
    return void relayContainers(process.argv.slice(3), readEnv()).catch(died);
  const env = readEnv();
  // Rodando pelo AppImage, o `--no-sandbox` do AppRun chega como argumento (shared/kernel/appimage).
  const args = process.argv.slice(1).filter((arg) => !arg.endsWith('.js') && arg !== SANDBOX_FLAG);
  const [command = 'serve'] = args;
  if (command === 'serve') adoptLoginShell(say);
  if (command === 'serve') return void serve(env).catch(died);
  if (command === 'pipe') return void pipe(env).catch(died);
  if (command === 'install' || command === 'uninstall') return manageService(env, command);
  fatal(`Comando desconhecido: ${command}. Use serve, install, uninstall ou pipe.`);
}

main();
