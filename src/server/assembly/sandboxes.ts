import { join } from 'node:path';
import { CreateHandler as CreateSandboxHandler } from '../modules/sandboxes/handlers/create.handler';
import { ListHandler as ListSandboxesHandler } from '../modules/sandboxes/handlers/list.handler';
import { LogHandler as SandboxLogHandler } from '../modules/sandboxes/handlers/log.handler';
import { RecipeHandler } from '../modules/sandboxes/handlers/recipe.handler';
import { RemoveHandler as RemoveSandboxHandler } from '../modules/sandboxes/handlers/remove.handler';
import { SaveHandler as SaveRecipeHandler } from '../modules/sandboxes/handlers/save.handler';
import { StartHandler as StartSandboxHandler } from '../modules/sandboxes/handlers/start.handler';
import { StopHandler as StopSandboxHandler } from '../modules/sandboxes/handlers/stop.handler';
import { RecipesRepository } from '../modules/sandboxes/repositories/recipes.repository';
import { RecordsRepository } from '../modules/sandboxes/repositories/records.repository';
import { RunsRepository } from '../modules/sandboxes/repositories/runs.repository';
import { ChooseService } from '../modules/sandboxes/services/choose.service';
import { ContainerToolsService } from '../modules/sandboxes/services/container-tools.service';
import { ContainersService } from '../modules/sandboxes/services/containers.service';
import { HaltService } from '../modules/sandboxes/services/halt.service';
import { RelayService } from '../modules/sandboxes/services/relay.service';
import { GlanceService } from '../modules/sandboxes/services/glance.service';
import { HealthService } from '../modules/sandboxes/services/health.service';
import { PulseService } from '../modules/sandboxes/services/pulse.service';
import { SelectService } from '../modules/sandboxes/services/select.service';
import { AppsService } from '../modules/sandboxes/services/apps.service';
import { ChooseAppsService } from '../modules/sandboxes/services/choose-apps.service';
import { ChoiceService } from '../modules/sandboxes/services/choice.service';
import { PartsService } from '../modules/sandboxes/services/parts.service';
import { CopyService } from '../modules/sandboxes/services/copy.service';
import { CreateService as CreateSandboxService } from '../modules/sandboxes/services/create.service';
import { RegisterService } from '../modules/sandboxes/services/register.service';
import { RiseService } from '../modules/sandboxes/services/rise.service';
import { ResetService } from '../modules/sandboxes/services/reset.service';
import { SweepService } from '../modules/sandboxes/services/sweep.service';
import { UsageService } from '../modules/sandboxes/services/usage.service';
import { LimitService } from '../modules/sandboxes/services/limit.service';
import { WaitlistService } from '../modules/sandboxes/services/waitlist.service';
import { FreedService } from '../modules/sandboxes/services/freed.service';
import { UsageHandler } from '../modules/sandboxes/handlers/usage.handler';
import { SpentHandler } from '../modules/sandboxes/handlers/spent.handler';
import { TallyHandler } from '../modules/sandboxes/handlers/tally.handler';
import { SpentService } from '../modules/sandboxes/services/spent.service';
import { TallyService } from '../modules/sandboxes/services/tally.service';
import { LimitHandler } from '../modules/sandboxes/handlers/limit.handler';
import { ContainersHandler } from '../modules/sandboxes/handlers/containers.handler';
import { SelectHandler } from '../modules/sandboxes/handlers/select.handler';
import { HaltHandler } from '../modules/sandboxes/handlers/halt.handler';
import { TreeAdapter } from '../shared/providers/meter/adapters/tree.adapter';
import { SwitchService } from '../modules/sandboxes/services/switch.service';
import { DiscardService } from '../modules/sandboxes/services/discard.service';
import { RetireService } from '../modules/sandboxes/services/retire.service';
import { LaunchService } from '../modules/sandboxes/services/launch.service';
import { LeaseService } from '../modules/sandboxes/services/lease.service';
import { ListService as ListSandboxesService } from '../modules/sandboxes/services/list.service';
import { LogService as SandboxLogService } from '../modules/sandboxes/services/log.service';
import { IsolateService } from '../modules/sandboxes/services/isolate.service';
import { PlanService } from '../modules/sandboxes/services/plan.service';
import { PrepareService } from '../modules/sandboxes/services/prepare.service';
import { RecipeService } from '../modules/sandboxes/services/recipe.service';
import { RemoveService as RemoveSandboxService } from '../modules/sandboxes/services/remove.service';
import { RunService } from '../modules/sandboxes/services/run.service';
import { SaveService as SaveRecipeService } from '../modules/sandboxes/services/save.service';
import { ShutdownService } from '../modules/sandboxes/services/shutdown.service';
import { StageService } from '../modules/sandboxes/services/stage.service';
import { StartService as StartSandboxService } from '../modules/sandboxes/services/start.service';
import { StopService as StopSandboxService } from '../modules/sandboxes/services/stop.service';
import { SuggestService } from '../modules/sandboxes/services/suggest.service';
import { ViewService as SandboxViewService } from '../modules/sandboxes/services/view.service';
import { ToolsService as SandboxToolsService } from '../modules/sandboxes/services/tools.service';
import { LookService } from '../modules/sandboxes/services/look.service';
import { inheritedEnv, type Env } from '../shared/config/env';
import { processTree, scriptInterpreter, terminalShell } from './system';
import type { Handler } from '../../shared/kernel/handler';
import { ok } from '../../shared/kernel/result';
import { YamlAdapter } from '../shared/providers/compose/adapters/yaml.adapter';
import {
  DockerCliAdapter,
  type DockerCliConfig,
} from '../shared/providers/containers/adapters/docker-cli.adapter';
import { FsAdapter } from '../shared/providers/documents/adapters/fs.adapter';
import { NetAdapter } from '../shared/providers/ports/adapters/net.adapter';
import { ChildProcessAdapter as SupervisorAdapter } from '../shared/providers/supervisor/adapters/child-process.adapter';
import { ChildProcessAdapter } from '../shared/providers/processes/adapters/child-process.adapter';
import { NodePtyAdapter } from '../shared/providers/terminal/adapters/node-pty.adapter';
import { CloseHandler as CloseTerminalHandler } from '../modules/terminals/handlers/close.handler';
import { ListHandler as ListTerminalsHandler } from '../modules/terminals/handlers/list.handler';
import { OpenHandler as OpenTerminalHandler } from '../modules/terminals/handlers/open.handler';
import { ReadHandler as ReadTerminalHandler } from '../modules/terminals/handlers/read.handler';
import { ResizeHandler as ResizeTerminalHandler } from '../modules/terminals/handlers/resize.handler';
import { WriteHandler as WriteTerminalHandler } from '../modules/terminals/handlers/write.handler';
import { SessionsRepository } from '../modules/terminals/repositories/sessions.repository';
import { CloseService as CloseTerminalService } from '../modules/terminals/services/close.service';
import { EnvironService } from '../modules/terminals/services/environ.service';
import { ListService as ListTerminalsService } from '../modules/terminals/services/list.service';
import { OpenService as OpenTerminalService } from '../modules/terminals/services/open.service';
import { ReadService as ReadTerminalService } from '../modules/terminals/services/read.service';
import { ResizeService as ResizeTerminalService } from '../modules/terminals/services/resize.service';
import { ShutdownService as ShutdownTerminalsService } from '../modules/terminals/services/shutdown.service';
import { WriteService as WriteTerminalService } from '../modules/terminals/services/write.service';
import { background, cycle } from '../../shared/kernel/background';
import type { Job } from '../../shared/kernel/job';
import type { ClockProvider } from '../shared/providers/clock/clock.provider';
import type { TransportProvider } from '../shared/providers/transport/transport.provider';
import type { DocumentsProvider } from '../shared/providers/documents/documents.provider';
import type { LogProvider } from '../shared/providers/log/log.provider';
import type { GitProvider } from '../shared/providers/git/git.provider';

/**
 * A montagem dos sandboxes e dos terminais deles (parte da montagem do servidor, `index.ts`, que é
 * quem a chama).
 */

/** O que da fundação do servidor esta parte usa. */
interface Base {
  readonly documents: DocumentsProvider;
  readonly disk: DocumentsProvider;
  readonly clock: ClockProvider;
  readonly git: GitProvider;
  readonly jobs: Job[];
  /** Por onde o que muda nos sandboxes e terminais é avisado aos clientes. */
  readonly transport: TransportProvider;
  /** O registro do servidor (a limpeza, a saúde e os erros dos laços de fundo). */
  readonly log: LogProvider;
}

/**
 * Um arquivo do app que roda fora dele (um launcher): no app instalado, o que está no asar mora ao
 * lado, desempacotado (`asarUnpack` no electron-builder).
 */
function unpacked(path: string): string {
  return path.replace(/([\\/])app\.asar([\\/])/, '$1app.asar.unpacked$2');
}

/**
 * Os containers dos sandboxes: o launcher `docker` deste sistema (estático, em resources/bin), que vai
 * à frente no PATH do sandbox e repassa cada comando a este servidor (`containers`), rodado pelo
 * mesmo binário. O servidor sai num arquivo só (out/main/server.js), dois níveis abaixo da raiz.
 */
export function containersConfig(): DockerCliConfig {
  const system = process.platform === 'win32' ? 'windows' : 'posix';
  return {
    launchers: unpacked(join(import.meta.dirname, '..', '..', 'resources', 'bin', system)),
    runtime: process.execPath,
    entry: process.argv[1] ?? join(import.meta.dirname, 'server.js'),
  };
}

/** Um aviso do docker do sandbox, para quem o chamou. */
function warn(text: string): void {
  process.stderr.write(`${text}\n`);
}

/**
 * Um comando de container pedido dentro de um sandbox, que o launcher repassou: vai às cópias do
 * sandbox (a pasta dele vem em VERBO_CONTAINERS) e roda com a entrada e as saídas de quem pediu. O
 * modo Node do binário, que o launcher ligou, não passa ao docker.
 */
export async function relayContainers(args: readonly string[], own: Env): Promise<void> {
  const folder = own.VERBO_CONTAINERS;
  const { VERBO_CONTAINERS: _folder, ELECTRON_RUN_AS_NODE: _node, ...rest } = inheritedEnv();
  const env = Object.fromEntries(
    Object.entries(rest).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
  if (folder === undefined) {
    warn('Sem VERBO_CONTAINERS: o docker do Verbo só roda dentro de um sandbox.');
    process.exitCode = 2;
    return;
  }
  const relay = new RelayService(
    new DockerCliAdapter(containersConfig()),
    new ChildProcessAdapter(),
  );
  process.exitCode = await relay.execute({ folder, args, cwd: process.cwd(), env }, warn);
}

/**
 * O que os sandboxes e a fila de testes dividem: os registros (as portas de um não vão para o
 * outro), a reserva de portas (uma fila só no servidor), as receitas, a pasta das cópias, o compose
 * e os containers (com o launcher que a montagem escolheu).
 */
export function sandboxKit(base: Base, secret: string, containers: DockerCliConfig) {
  const records = new RecordsRepository(base.documents, base.transport);
  const recipes = new RecipesRepository(base.disk);
  const ports = new NetAdapter();
  const compose = new YamlAdapter();
  const docker = new DockerCliAdapter(containers);
  return {
    records,
    recipes,
    ports,
    compose,
    docker,
    supervisor: new SupervisorAdapter(inheritedEnv(), {
      tree: processTree,
      interpreter: scriptInterpreter,
      // Os grupos abertos ficam anotados na pasta privada: os que sobrarem de uma queda são colhidos ao subir.
      ledger: {
        file: join(secret, 'supervised.json'),
        identity: (pid) => processTree.identity(pid),
      },
    }),
    copies: new FsAdapter(join(secret, '..', 'sandboxes')),
    lease: new LeaseService(records, ports, docker, base.log),
    plans: new PlanService(recipes, base.disk, compose),
  };
}

export type Kit = ReturnType<typeof sandboxKit>;

/** Copiar os arquivos e isolar os composes, com a saída indo para os `runs` dados. */
export function staging(base: Base, kit: Kit, runs: RunsRepository): StageService {
  const isolate = new IsolateService(base.disk, kit.compose, kit.docker);
  return new StageService(new CopyService(base.disk, runs), isolate);
}

/**
 * Os terminais dos sandboxes: um shell (PTY) na pasta de um deles, com o ambiente da aplicação. As
 * sessões ficam na memória e saem junto com o servidor.
 */
function terminaling(base: Base, kit: Kit, runs: RunsRepository): Handler[] {
  const sessions = new SessionsRepository(base.clock, base.transport);
  const environ = new EnvironService(kit.plans, staging(base, kit, runs));
  const shutdown = new ShutdownTerminalsService(sessions);
  base.jobs.push({
    name: 'terminals',
    start: () => Promise.resolve(ok('prontos')),
    stop: () => {
      const closed = shutdown.execute();
      return Promise.resolve(
        closed.ok ? ok(`${String(closed.value)} terminal(is) fechado(s)`) : closed,
      );
    },
  });
  return [
    new ListTerminalsHandler(new ListTerminalsService(kit.records, sessions)),
    new OpenTerminalHandler(
      new OpenTerminalService(
        kit.records,
        environ,
        new NodePtyAdapter(inheritedEnv(), terminalShell(inheritedEnv())),
        sessions,
      ),
    ),
    new ReadTerminalHandler(new ReadTerminalService(sessions)),
    new WriteTerminalHandler(new WriteTerminalService(sessions)),
    new ResizeTerminalHandler(new ResizeTerminalService(sessions)),
    new CloseTerminalHandler(new CloseTerminalService(sessions)),
  ];
}

/** De quanto em quanto tempo a limpeza procura sandboxes sem uso (1 minuto). */
const SWEEP_MS = 60_000;
/** De quanto em quanto tempo a saúde dos sandboxes no ar é conferida (o ponto na interface). */
const PULSE_MS = 5000;

/**
 * O trabalho dos sandboxes no servidor: de minuto em minuto, apaga os que estão há 1 hora sem uso; a
 * cada 5 segundos, confere a saúde dos que estão no ar; ao sair, fecha a fila do limite (ninguém mais
 * sobe) e para todos os que estão rodando.
 */
function sandboxesJob(
  base: Base,
  { sweep, pulse }: { readonly sweep: SweepService; readonly pulse: PulseService },
  close: () => void,
  shutdown: ShutdownService,
): Job {
  const halt = new AbortController();
  const failed = (error: unknown): void => {
    base.log.write({
      level: 'error',
      scope: 'sandboxes',
      message: 'Um laço de fundo lançou.',
      error,
    });
  };
  async function pulsing(): Promise<void> {
    await base.clock.sleep(PULSE_MS);
    if (halt.signal.aborted) return;
    await pulse.execute();
  }
  async function sweeping(): Promise<void> {
    await base.clock.sleep(SWEEP_MS);
    if (halt.signal.aborted) return;
    const swept = await sweep.execute();
    const removed = swept.ok ? swept.value.removed : [];
    const problems = swept.ok
      ? swept.value.failed.map((error) => error.message)
      : [swept.error.message];
    const say = (message: string, level: 'info' | 'warn'): void => {
      base.log.write({ level, scope: 'sandboxes', message });
    };
    if (removed.length > 0) say(`apagados por falta de uso: ${removed.join(', ')}`, 'info');
    for (const message of problems) say(`limpeza: ${message}`, 'warn');
  }
  const loop = (step: () => Promise<void>, ms: number): void =>
    cycle({ step, rest: () => base.clock.sleep(ms), stop: halt.signal, failed });
  return {
    name: 'sandboxes',
    start: () => {
      loop(sweeping, SWEEP_MS);
      loop(pulsing, PULSE_MS);
      return Promise.resolve(ok('prontos; os sem uso há 1 hora são apagados'));
    },
    stop: async () => {
      halt.abort();
      close();
      const stopped = await shutdown.execute();
      return stopped.ok ? ok(`${String(stopped.value.length)} sandbox(es) parado(s)`) : stopped;
    },
  };
}

/**
 * Os sandboxes: worktrees limpas dos projetos (na pasta `sandboxes`, ao lado da privada), cada uma
 * com portas só dela, onde a aplicação sobe como a receita do projeto manda. Quando o servidor sai,
 * as aplicações saem com ele. Os agentes sobem a da cópia da tarefa pelas ferramentas `sandbox_*`.
 */
export function sandboxing(base: Base, kit: Kit) {
  const { records, recipes, docker, copies } = kit;
  const runs = new RunsRepository(base.clock, base.transport);
  const view = new SandboxViewService(runs);
  const run = new RunService(runs, kit.supervisor, kit.ports);
  const launch = new LaunchService(records, runs, staging(base, kit, runs), run);
  const prepare = new PrepareService(records, kit.plans, kit.lease, runs);
  const start = new StartSandboxService(prepare, launch, view, base.log);
  const stop = new StopSandboxService(records, runs, view, docker);
  const shutdown = new ShutdownService(runs, stop);
  const discard = new DiscardService(base.git, copies, docker);
  const remove = new RemoveSandboxService(records, runs, discard, stop);
  const waitlist = new WaitlistService(records, runs, start);
  const freed = new FreedService(records, waitlist);
  // Quem sai do ar abre a vaga do limite; saindo o servidor (parando todos), ninguém mais sobe.
  const queue = { open: true };
  runs.watch((id, status) => {
    if (!queue.open) return;
    background(
      () => freed.execute(id, status),
      (error) => {
        base.log.write({
          level: 'error',
          scope: 'sandboxes',
          message: 'A vaga liberada lançou.',
          error,
        });
      },
    );
  });
  const sweep = new SweepService(
    records,
    runs,
    remove,
    new ResetService(records, stop, docker, copies),
  );
  const health = new HealthService(records, kit.plans, kit.ports, runs);
  const pulse = new PulseService(runs, health);
  base.jobs.push(sandboxesJob(base, { sweep, pulse }, () => (queue.open = false), shutdown));
  const register = new RegisterService(records, base.git, copies, base.clock);
  const create = new CreateSandboxService(register, start, view);
  const look = new LookService(records, runs, view, kit.plans);
  const select = new SelectService(records, kit.plans);
  const choose = new ChooseService(register, select);
  const containers = new ContainersService(records, kit.plans, docker);
  const halt = new HaltService(records, docker);
  const parts = new PartsService(containers, new AppsService(records, kit.plans));
  const choice = new ChoiceService(select, new ChooseAppsService(records, kit.plans));
  const tools = new SandboxToolsService(
    new GlanceService(look, health),
    new SwitchService(choose, look, stop, base.clock),
    new RiseService(create, look, health, base.clock),
    stop,
  );
  const listed = new ListSandboxesService(records, view);
  const usage = new UsageService(records, runs, docker, new TreeAdapter(processTree));
  const handlers: Handler[] = [
    new ListSandboxesHandler(listed),
    new UsageHandler(usage),
    new TallyHandler(new TallyService(listed)),
    new SpentHandler(new SpentService(listed, usage)),
    new LimitHandler(new LimitService(records, waitlist)),
    new ContainersHandler(parts),
    new SelectHandler(choice),
    new HaltHandler(halt),
    new CreateSandboxHandler(create),
    new StartSandboxHandler(start),
    new StopSandboxHandler(stop),
    new RemoveSandboxHandler(new RetireService(records, base.git, remove)),
    new SandboxLogHandler(new SandboxLogService(records, runs)),
    new RecipeHandler(new RecipeService(recipes, new SuggestService(base.disk))),
    new SaveRecipeHandler(new SaveRecipeService(recipes)),
    ...terminaling(base, kit, runs),
  ];
  return {
    tools,
    containers: new ContainerToolsService(look, parts, choice, halt),
    handlers,
  };
}
