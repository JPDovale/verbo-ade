import { homedir } from 'node:os';
import { join, resolve as absolutePath } from 'node:path';
import { ok } from '../shared/kernel/result';
import { thrown } from '../shared/kernel/log';
import { InstallService } from './modules/host/services/install.service';
import { UninstallService } from './modules/host/services/uninstall.service';
import { readEnv, type Env } from './shared/config/env';
import { PidFileAdapter } from './shared/providers/lock/adapters/pid-file.adapter';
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
import { metrics, type Metrics } from './assembly/metrics';
import { adoptLoginShell, folders } from './assembly/places';
import { projects } from './assembly/projects';
import { rooms } from './assembly/rooms';
import { relayContainers, sandboxes } from './assembly/sandboxes';
import { settings } from './assembly/settings';
import * as survival from './assembly/survival';
import { systemService } from './assembly/system';
import { terminals } from './assembly/terminals';
import { tests } from './assembly/tests';
import { transcription } from './assembly/transcription';
import { triggers } from './assembly/triggers';

/**
 * Toma o lock da pasta de configuração (`server.lock`, com o PID do dono) antes de mexer em qualquer
 * arquivo dela: um segundo processo não grava por cima. Sem ele, `needed` encerra; senão só avisa.
 */
function holdLock(env: Env, needed: boolean): boolean {
  const lock = new PidFileAdapter(join(folders(env).config, 'server.lock'));
  const held = lock.acquire();
  if (!held.ok && needed) fatal(held.error.message);
  if (!held.ok) process.stderr.write(`${held.error.message} Só leitura: nada é gravado.\n`);
  if (held.ok) process.once('exit', () => lock.release());
  return held.ok;
}

/**
 * A parte da montagem de que as métricas precisam: as conexões, os agentes, os projetos, a
 * hospedagem do código e as próprias métricas. O CLI `metrics` para aqui; o servidor segue.
 */
function measured(base: Base) {
  const linked = connections(base);
  const known = agents(base, linked.exports);
  const owned = projects(base, known.exports, linked.exports);
  const hosted = codeHost(base);
  const measures = metrics(base, hosted.exports, owned.exports);
  return { linked, known, owned, hosted, measures };
}

/**
 * A montagem do servidor: a fábrica de cada módulo, chamada uma vez, na ordem do grafo dos módulos
 * (quem depende vem depois de quem ele usa), recebendo o que os outros expõem. Os módulos voltam na
 * ordem em que os trabalhos deles sobem.
 */
function assemble(base: Base) {
  const { linked, known, owned, hosted, measures } = measured(base);
  const approved = approvals(base, owned.exports);
  const viewer = browser(base);
  const queue = commands(base);
  const needs = { runtimes: linked.exports.runtimes, executions: measures.exports.executions };
  const boxes = sandboxes(base, needs, owned.exports);
  const checks = tests(base, boxes.exports, {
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
    metrics: measures.exports,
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
    measures,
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
    machine(),
    transcription(base),
  ];
  return { modules, sandboxes: boxes.exports, host: server.exports };
}

/** O servidor: monta os módulos, atende os clientes no socket e sobe os trabalhos de fundo. */
async function serve(env: Env): Promise<void> {
  holdLock(env, true);
  const base = foundations(env, say);
  survival.survive(process, base.log);
  // A impressão do código fica a de agora: depois de uma atualização, a interface vê a diferença.
  base.lifecycle.identity();
  const assembled = assemble(base);
  await survival.reapOrphans(assembled.sandboxes.supervisor, base.log);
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

function fatal(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

function manageService(env: Env, command: 'install' | 'uninstall'): void {
  const services = systemService(homedir());
  if (services === null) fatal(`Sem serviço do sistema para ${process.platform}.`);
  const result =
    command === 'install'
      ? new InstallService(services, foundations(env, say).lifecycle).execute()
      : new UninstallService(services).execute();
  if (!result.ok) fatal(result.error.message);
  say(`Serviço ${command === 'install' ? 'instalado' : 'removido'}: ${result.value}`);
}

/**
 * O relatório de métricas de um projeto. Com o servidor rodando (ele tem o lock), o CLI só lê: a
 * observação nova (`--refresh`) e o acerto das execuções gravam, e ficam com o servidor.
 */
async function report(env: Env, args: readonly string[]): Promise<void> {
  const paths = args.filter((arg) => arg !== '--refresh');
  if (paths.length > 1) fatal('Use metrics [pasta-do-projeto] [--refresh].');
  const project = absolutePath(paths[0] ?? '.');
  const held = holdLock(env, args.includes('--refresh'));
  const measures = measured(foundations(env, say)).measures.exports;
  if (args.includes('--refresh')) await refreshMetrics(measures, project);
  const settled = held ? measures.settle.execute() : ok(0);
  if (!settled.ok) fatal(settled.error.message);
  const reported = measures.report.execute(project);
  if (!reported.ok) fatal(reported.error.message);
  say(JSON.stringify(reported.value, null, 2));
}

/** A observação nova dos PRs do projeto, pelo code-host. */
async function refreshMetrics(measures: Metrics, project: string): Promise<void> {
  const known = measures.pulls.forProject(project);
  const refreshed = await measures.sync.execute(project, true, known);
  if (!refreshed.ok) fatal(refreshed.error.message);
  if (refreshed.value.unavailable.length > 0)
    process.stderr.write(`Sem observação nova para: ${refreshed.value.unavailable.join(', ')}\n`);
}

/** A linha de comando: `serve` (o padrão), `install`, `uninstall`, `metrics` e `containers`. */
function main(): void {
  // O launcher dos sandboxes: os argumentos vão inteiros ao docker (até os que terminam em .js).
  if (process.argv[2] === 'containers')
    return void relayContainers(process.argv.slice(3), readEnv()).catch(died);
  const env = readEnv();
  const args = process.argv.slice(1).filter((arg) => !arg.endsWith('.js'));
  const [command = 'serve', ...rest] = args;
  if (command === 'serve' || command === 'metrics') adoptLoginShell(say);
  if (command === 'serve') return void serve(env).catch(died);
  if (command === 'install' || command === 'uninstall') return manageService(env, command);
  if (command === 'metrics') return void report(env, rest).catch(died);
  fatal(`Comando desconhecido: ${command}. Use serve, install, uninstall ou metrics.`);
}

main();
