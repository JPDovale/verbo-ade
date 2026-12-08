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
import { AssignService } from '../modules/sandboxes/services/assign.service';
import { CheckoutService } from '../modules/sandboxes/services/checkout.service';
import { CompanionsService } from '../modules/sandboxes/services/companions.service';
import { DisbandService } from '../modules/sandboxes/services/disband.service';
import { FollowService } from '../modules/sandboxes/services/follow.service';
import { GatherService } from '../modules/sandboxes/services/gather.service';
import { ReachService } from '../modules/sandboxes/services/reach.service';
import { ReserveService } from '../modules/sandboxes/services/reserve.service';
import { GuardService } from '../modules/sandboxes/services/guard.service';
import { IterateService } from '../modules/sandboxes/services/iterate.service';
import { OwnService } from '../modules/sandboxes/services/own.service';
import { PickService } from '../modules/sandboxes/services/pick.service';
import { ToolboxService } from '../modules/sandboxes/services/toolbox.service';
import { WorkplaceService } from '../modules/sandboxes/services/workplace.service';
import type { Assembled, Base } from './base';
import type { Connections } from './connections';
import type { Metrics } from './metrics';
import type { Projects } from './projects';
import { inheritedEnv, type Env } from '../shared/config/env';
import { processTree, scriptInterpreter } from './system';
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
import { background, cycle } from '../../shared/kernel/background';
import type { Job } from '../../shared/kernel/job';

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
function containersConfig(): DockerCliConfig {
  const system = process.platform === 'win32' ? 'windows' : 'posix';
  return {
    launchers: unpacked(join(import.meta.dirname, '..', '..', 'resources', 'bin', system)),
    runtime: process.execPath,
    entry: process.argv[1] ?? join(import.meta.dirname, 'server.js'),
    files: (folder) => new FsAdapter(folder),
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
 * O que os sandboxes expõem: os registros (os sandboxes, as cópias das tarefas e as vagas da fila de
 * testes, com as portas de um longe das do outro), as execuções na memória, as receitas, a pasta das
 * cópias, os containers, o supervisor dos processos e o que sobe uma aplicação; e, para os chats, as
 * cópias das tarefas e as ferramentas `sandbox_*`.
 */
export interface Sandboxes {
  readonly records: RecordsRepository;
  readonly recipes: RecipesRepository;
  readonly runs: RunsRepository;
  readonly docker: DockerCliAdapter;
  readonly supervisor: SupervisorAdapter;
  readonly copies: FsAdapter;
  readonly plans: PlanService;
  readonly stage: StageService;
  readonly run: RunService;
  readonly prepare: PrepareService;
  readonly guard: GuardService;
  readonly assign: AssignService;
  readonly own: OwnService;
  readonly pick: PickService;
  readonly workplace: WorkplaceService;
  readonly toolbox: ToolboxService;
  /** As outras pastas do contexto que um turno alcança (as do projeto, ou as worktrees delas). */
  readonly reach: ReachService;
}

/**
 * As peças que não guardam nada: as receitas, a reserva de portas (uma fila só no servidor), o
 * compose, os containers (com o launcher deste sistema) e o supervisor dos processos.
 */
function parts(base: Base, records: RecordsRepository) {
  const recipes = new RecipesRepository(base.disk);
  const ports = new NetAdapter();
  const compose = new YamlAdapter();
  const docker = new DockerCliAdapter(containersConfig());
  return {
    recipes,
    ports,
    compose,
    docker,
    supervisor: new SupervisorAdapter(inheritedEnv(), {
      tree: processTree,
      interpreter: scriptInterpreter,
      // Os grupos abertos ficam anotados na pasta privada: os que sobrarem de uma queda são colhidos ao subir.
      ledger: {
        file: join(base.secret, 'supervised.json'),
        identity: (pid) => processTree.identity(pid),
      },
    }),
    copies: new FsAdapter(join(base.secret, '..', 'sandboxes')),
    lease: new LeaseService(records, ports, docker, base.log),
    plans: new PlanService(recipes, base.disk, compose, records),
  };
}

type Parts = ReturnType<typeof parts>;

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
 * A subida e a parada: preparar (as portas), copiar os arquivos, isolar os composes e rodar a
 * aplicação; a fila do limite de cada projeto, que anda quando alguém sai do ar (saindo o servidor,
 * ninguém mais sobe), e a limpeza e a saúde de fundo.
 */
function lifecycle(base: Base, records: RecordsRepository, kit: Parts, runs: RunsRepository) {
  const { docker, copies } = kit;
  const view = new SandboxViewService(runs);
  const run = new RunService(runs, kit.supervisor, kit.ports);
  const isolate = new IsolateService(base.disk, kit.compose, docker);
  const stage = new StageService(new CopyService(base.disk, runs), isolate);
  const prepare = new PrepareService(records, kit.plans, kit.lease, runs);
  const launch = new LaunchService(records, runs, stage, run);
  const start = new StartSandboxService(prepare, launch, view, base.log);
  const stop = new StopSandboxService(records, runs, view, docker);
  const remove = new RemoveSandboxService(
    records,
    runs,
    new DiscardService(base.git, copies, docker),
    stop,
  );
  const waitlist = new WaitlistService(records, runs, start);
  const freed = new FreedService(records, waitlist);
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
  const pulse = new PulseService(runs, records, health);
  const shutdown = new ShutdownService(runs, records, stop);
  const job = sandboxesJob(base, { sweep, pulse }, () => (queue.open = false), shutdown);
  return { view, run, stage, prepare, start, stop, remove, waitlist, health, job };
}

/**
 * As cópias de trabalho das tarefas: a de cada tarefa que a pessoa delega num projeto (um sandbox da
 * tarefa), a que o agente cria para iterar com a pessoa (daí em diante, uma tarefa de iteração) e a
 * que o chat escolhe ao abrir.
 */
function workplaces(
  base: Base,
  records: RecordsRepository,
  copies: FsAdapter,
  { branches, runtimes, executions }: Pick<Projects, 'branches'> & Needs,
) {
  const assign = new AssignService(
    base.git,
    branches,
    new CheckoutService(base.git, copies, base.clock),
    records,
  );
  const own = new OwnService(records);
  return {
    assign,
    own,
    pick: new PickService(records, base.git, assign),
    workplace: new WorkplaceService(assign, own),
    iterate: new IterateService(assign, own, executions.iterate, runtimes),
  };
}

/** O que os sandboxes usam das conexões (os harnesses) e das métricas (a tarefa de iteração). */
type Needs = Pick<Connections, 'runtimes'> & Pick<Metrics, 'executions'>;

/**
 * Os sandboxes: worktrees limpas dos projetos (na pasta `sandboxes`, ao lado da privada), cada uma
 * com portas só dela, onde a aplicação sobe como a receita do projeto manda. Quando o servidor sai,
 * as aplicações saem com ele. Os agentes sobem a da cópia da tarefa pelas ferramentas `sandbox_*`.
 */
export function sandboxes(
  base: Base,
  needs: Needs,
  { branches, folders, context }: Pick<Projects, 'branches' | 'folders' | 'context'>,
): Assembled<Sandboxes> {
  const records = new RecordsRepository(base.documents, base.transport);
  const runs = new RunsRepository(base.clock, base.transport);
  const kit = parts(base, records);
  const { recipes, docker } = kit;
  const live = lifecycle(base, records, kit, runs);
  const { view, stop, start } = live;
  const tasks = workplaces(base, records, kit.copies, { ...needs, branches });
  const register = new RegisterService(records, base.git, kit.copies, base.clock);
  const follow = new FollowService(
    branches,
    new CheckoutService(base.git, kit.copies, base.clock),
    records,
  );
  const companions = new CompanionsService(folders, records, register, follow);
  const reserve = new ReserveService(kit.plans, kit.lease, records);
  const gather = new GatherService(start, view, companions, reserve);
  const create = new CreateSandboxService(register, gather, view);
  const look = new LookService(records, runs, view, kit.plans);
  const select = new SelectService(records, kit.plans);
  const containers = new ContainersService(records, kit.plans, docker);
  const halt = new HaltService(records, docker);
  const pieces = new PartsService(containers, new AppsService(records, kit.plans));
  const choice = new ChoiceService(select, new ChooseAppsService(records, kit.plans));
  const tools = new SandboxToolsService(
    new GlanceService(look, live.health),
    new SwitchService(new ChooseService(register, select), look, stop, base.clock),
    new RiseService(create, look, live.health, base.clock),
    stop,
  );
  const listed = new ListSandboxesService(records, view);
  const usage = new UsageService(records, runs, docker, new TreeAdapter(processTree));
  return {
    handlers: [
      new ListSandboxesHandler(listed),
      new UsageHandler(usage),
      new TallyHandler(new TallyService(listed)),
      new SpentHandler(new SpentService(listed, usage)),
      new LimitHandler(new LimitService(records, live.waitlist)),
      new ContainersHandler(pieces),
      new SelectHandler(choice),
      new HaltHandler(halt),
      new CreateSandboxHandler(create),
      new StartSandboxHandler(gather),
      new StopSandboxHandler(stop),
      new RemoveSandboxHandler(
        new DisbandService(records, new RetireService(records, base.git, live.remove)),
      ),
      new SandboxLogHandler(new SandboxLogService(records, runs)),
      new RecipeHandler(new RecipeService(recipes, new SuggestService(base.disk))),
      new SaveRecipeHandler(new SaveRecipeService(recipes)),
    ],
    jobs: [live.job],
    exports: {
      ...kit,
      records,
      runs,
      stage: live.stage,
      run: live.run,
      prepare: live.prepare,
      guard: new GuardService(base.git),
      reach: new ReachService(context, records, companions),
      ...tasks,
      toolbox: new ToolboxService(
        tools,
        new ContainerToolsService(look, pieces, choice, halt),
        tasks.iterate,
      ),
    },
  };
}
