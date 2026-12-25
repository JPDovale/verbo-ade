import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { FollowService } from '../services/follow.service';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { TestRun } from '../../../../shared/schemas/sandbox.schema';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock as RecordedDocker } from '../../../shared/providers/containers/mocks/recorded.mock';
import { RecordedMock as RecordedTransport } from '../../../shared/providers/transport/mocks/recorded.mock';
import { LimitsRepository } from '../../machine/repositories/limits.repository';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as FixedGit } from '../../../shared/providers/git/mocks/fixed.mock';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { ScriptedMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { RecipesRepository } from '../../sandboxes/repositories/recipes.repository';
import { RecordsRepository } from '../../sandboxes/repositories/records.repository';
import { RunsRepository } from '../../sandboxes/repositories/runs.repository';
import { CopyService } from '../../sandboxes/services/copy.service';
import { IsolateService } from '../../sandboxes/services/isolate.service';
import { LeaseService } from '../../sandboxes/services/lease.service';
import { PlanService } from '../../sandboxes/services/plan.service';
import { PrepareService } from '../../sandboxes/services/prepare.service';
import { RunService } from '../../sandboxes/services/run.service';
import { StageService } from '../../sandboxes/services/stage.service';
import { QueueRepository } from '../repositories/queue.repository';
import { BatteryService } from './battery.service';
import { CancelService } from './cancel.service';
import { EnqueueService } from './enqueue.service';
import { ScopeService } from './scope.service';
import { ExecuteService } from './execute.service';
import { FinishService } from './finish.service';
import { ListService } from './list.service';
import { LocateService } from './locate.service';
import { LogService } from './log.service';
import { PrimeService } from './prime.service';
import { ProvisionService } from './provision.service';
import { PumpService } from './pump.service';
import { RequestService } from './request.service';
import { SlotService } from './slot.service';
import { SuiteService } from './suite.service';
import { TestToolsService } from './test-tools.service';
import { WaitService } from './wait.service';

import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { LineageService } from './lineage.service';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';
import { RecallService } from './recall.service';
import { RememberService } from './remember.service';
import { StepService } from './step.service';
import { AdmitService } from './admit.service';
const roots: string[] = [];
const supervisors: ScriptedMock[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-tests-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  // As baterias de mentira que ficaram rodando terminam aqui, para nada ficar esperando.
  supervisors.splice(0).forEach((supervisor) => supervisor.spawned.forEach((run) => run.finish(0)));
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Deixa rodar tudo o que já está na fila das promessas (sem esperar tempo nenhum). */
function settle(): Promise<void> {
  return new Promise<void>((done) => {
    setImmediate(() => {
      done();
    });
  });
}

/** A hora do relógio parado. */
const AT = '2026-11-26T12:00:00.000Z';

/**
 * A receita do projeto: instala com `pnpm install` (que termina sozinho, com 0), uma porta e os
 * testes: duas vagas, a bateria `unit` (com nome e limite de 60 s) e a `e2e` (o limite padrão).
 */
const RECIPE =
  'version: 1\nsetup:\n  - pnpm install\nrun: pnpm dev\nports:\n  - env: PORT\ntests:\n  parallel: 2\n  suites:\n    - id: unit\n      name: Unitários\n      run: pnpm test\n      timeout: 60\n    - id: e2e\n      run: pnpm e2e\n';

/**
 * O projeto `loja` (com a receita dada), a pasta das cópias e a fila de testes montada como no
 * servidor (`testing`), com dublês: o git conhece o projeto e as fotos `foto-1`…`foto-6`, os
 * comandos de `quick` terminam sozinhos (as baterias rodam até alguém as terminar) e os ids saem do
 * relógio parado (`t1`, `t2`…).
 */
function world(
  recipe = RECIPE,
  quick: Readonly<Record<string, number>> = { 'pnpm install': 0 },
  broken: readonly string[] = [],
) {
  const project = join(folder(), 'loja');
  const copies = folder();
  mkdirSync(join(project, '.verbo'), { recursive: true });
  writeFileSync(join(project, '.verbo/sandbox.yaml'), recipe);
  const disk = new FsAdapter('/');
  const git = new FixedGit([project], 'Ana Souza', {
    all: ['main', 'foto-1', 'foto-2', 'foto-3', 'foto-4', 'foto-5', 'foto-6'],
    current: 'main',
  });
  const supervisor = new ScriptedMock(quick, broken);
  supervisors.push(supervisor);
  const ports = new TableMock();
  const docker = new RecordedDocker();
  const compose = new YamlAdapter();
  const clock = new FixedClock(AT);
  const records = new RecordsRepository(new FsAdapter(folder()));
  const recipes = new RecipesRepository(disk);
  const runs = new RunsRepository();
  const queue = new QueueRepository(new FsAdapter(folder()));
  const run = new RunService(runs, supervisor, ports);
  const prepare = new PrepareService(
    records,
    new PlanService(recipes, disk, compose),
    new LeaseService(records, ports, new RecordedDocker(), new MemoryLog()),
    runs,
  );
  const stage = new StageService(
    new CopyService(disk, runs),
    new IsolateService(disk, compose, docker),
  );
  const prime = new PrimeService(git, records, run);
  const provision = new ProvisionService(prepare, stage, prime, recipes);
  const finish = new FinishService(queue, git, clock, runs);
  const suite = new SuiteService(runs, supervisor, clock);
  const battery = new BatteryService(
    new StepService(suite, queue, new RecallService(queue), new RememberService(queue)),
    queue,
    docker,
  );
  const slots = new SlotService(git, new FsAdapter(copies), records, clock);
  const execute = new ExecuteService(slots, provision, battery, finish);
  const pump = new PumpService(queue, recipes, execute, clock);
  const enqueue = new EnqueueService(
    git,
    new ScopeService(recipes),
    new AdmitService(git, queue, new RecallService(queue)),
    clock,
  );
  const request = new RequestService(
    enqueue,
    pump,
    queue,
    new LineageService(records, new ManifestsRepository(new FsAdapter('/')), git),
  );
  const locate = new LocateService(records);
  const cancel = new CancelService(queue, runs, locate, finish);
  const board = new ListService(queue, recipes);
  const log = new LogService(queue, runs, locate);
  const wait = new WaitService(queue);
  const tools = new TestToolsService(request, new FollowService(wait, cancel, queue), board, git);
  return {
    project,
    copies,
    git,
    supervisor,
    docker,
    records,
    runs,
    queue,
    clock,
    prime,
    provision,
    finish,
    suite,
    battery,
    slots,
    execute,
    pump,
    enqueue,
    request,
    locate,
    cancel,
    board,
    log,
    wait,
    tools,
  };
}

type World = ReturnType<typeof world>;

/** A pasta da cópia de uma vaga (o id é `tests-loja-<vaga>-<token>`). */
function slotPath(w: World, id: string): string {
  return join(w.copies, id);
}

/** Uma execução como a fila a mostra: a primeira (`t-t1`), de todas as baterias, pedida pela pessoa. */
function testRun(w: World, fields: Partial<TestRun> = {}): TestRun {
  return {
    id: 't-t1',
    project: w.project,
    source: w.project,
    branch: 'main',
    commit: 'foto-1',
    tree: (fields.commit ?? 'foto-1').replace('foto-', 'arvore-'),
    base: null,
    suites: ['unit', 'e2e'],
    requester: null,
    status: 'running',
    slot: 1,
    ahead: 0,
    created: AT,
    started: AT,
    finished: null,
    results: [],
    error: null,
    ...fields,
  };
}

/** Os comandos que o supervisor rodou, na ordem. */
function scripts(w: World): string[] {
  return w.supervisor.spawned.map((spawned) => spawned.script);
}

/** Termina o comando rodado de número `at` com o código dado, e deixa a fila andar. */
async function end(w: World, at: number, code: number | null): Promise<void> {
  w.supervisor.spawned[at]?.finish(code);
  await settle();
}

/** A receita de um projeto com uma vaga só para os testes. */
const SINGLE = RECIPE.replace('  parallel: 2\n', '');

/**
 * Dois projetos, `loja` (com a receita dada) e `blog` (duas vagas), e a fila de testes montada como
 * no servidor, com o limite de testes da máquina dado: quando os limites mudam, a fila anda. Os
 * avisos da fila aos clientes ficam no transporte; `byHand` grava o mesmo `machine.yaml` (na pasta
 * `machineDir`) como a pessoa à mão, sem avisar a fila.
 */
function machineWorld(tests: number, recipe = RECIPE) {
  const loja = join(folder(), 'loja');
  const blog = join(folder(), 'blog');
  mkdirSync(join(loja, '.verbo'), { recursive: true });
  mkdirSync(join(blog, '.verbo'), { recursive: true });
  writeFileSync(join(loja, '.verbo/sandbox.yaml'), recipe);
  writeFileSync(join(blog, '.verbo/sandbox.yaml'), RECIPE);
  const disk = new FsAdapter('/');
  const git = new FixedGit([loja, blog], 'Ana Souza', {
    all: ['main', 'foto-1', 'foto-2', 'foto-3', 'foto-4', 'foto-5', 'foto-6'],
    current: 'main',
  });
  const supervisor = new ScriptedMock({ 'pnpm install': 0 });
  supervisors.push(supervisor);
  const ports = new TableMock();
  const docker = new RecordedDocker();
  const compose = new YamlAdapter();
  const clock = new FixedClock(AT);
  const transport = new RecordedTransport();
  const machineDir = folder();
  const limits = new LimitsRepository(new FsAdapter(machineDir));
  limits.write({ tests, sandboxes: null, commands: null });
  // O mesmo machine.yaml, editado sem a interface: ninguém é avisado.
  const byHand = new LimitsRepository(new FsAdapter(machineDir));
  const records = new RecordsRepository(new FsAdapter(folder()));
  const recipes = new RecipesRepository(disk);
  const runs = new RunsRepository();
  const queue = new QueueRepository(new FsAdapter(folder()), transport);
  const run = new RunService(runs, supervisor, ports);
  const prepare = new PrepareService(
    records,
    new PlanService(recipes, disk, compose),
    new LeaseService(records, ports, new RecordedDocker(), new MemoryLog()),
    runs,
  );
  const stage = new StageService(
    new CopyService(disk, runs),
    new IsolateService(disk, compose, docker),
  );
  const provision = new ProvisionService(
    prepare,
    stage,
    new PrimeService(git, records, run),
    recipes,
  );
  const finish = new FinishService(queue, git, clock, runs);
  const battery = new BatteryService(
    new StepService(
      new SuiteService(runs, supervisor, clock),
      queue,
      new RecallService(queue),
      new RememberService(queue),
    ),
    queue,
    docker,
  );
  const slots = new SlotService(git, new FsAdapter(folder()), records, clock);
  const execute = new ExecuteService(slots, provision, battery, finish);
  const pump = new PumpService(queue, recipes, execute, clock);
  queue.readMachine(() => limits.limit('tests'));
  limits.watch(() => {
    pump.execute();
  });
  const admit = new AdmitService(git, queue, new RecallService(queue));
  const enqueue = new EnqueueService(git, new ScopeService(recipes), admit, clock);
  const request = new RequestService(
    enqueue,
    pump,
    queue,
    new LineageService(records, new ManifestsRepository(new FsAdapter('/')), git),
  );
  return {
    loja,
    blog,
    git,
    supervisor,
    limits,
    byHand,
    machineDir,
    queue,
    pump,
    enqueue,
    request,
    transport,
  };
}

type MachineWorld = ReturnType<typeof machineWorld>;

/** Uma execução pedida pela pessoa, de todas as baterias, posta na fila sem andar com ela. */
async function queueIn(w: MachineWorld, source: string): Promise<void> {
  await w.enqueue.execute({ source, suites: [], requester: null, base: null });
}

/** Cada execução (da mais nova para a mais antiga): o id, o estado, a vaga e o motivo da espera. */
function lineOf(w: MachineWorld): unknown[] {
  return w.queue.all().map((run) => [run.id, run.status, run.slot, run.waitsFor]);
}

/** Quantas vezes os clientes ouviram que a execução mudou. */
function heard(w: MachineWorld, project: string, id: string): number {
  const wanted = JSON.stringify({ project, id });
  return w.transport.published.filter((event) => JSON.stringify(event.data) === wanted).length;
}

/**
 * Termina com sucesso as baterias da execução que começou primeiro (o `pnpm test` e, depois, o
 * `pnpm e2e`), e deixa a fila andar.
 */
async function pass(w: MachineWorld): Promise<void> {
  const before = w.supervisor.spawned.map((spawned) => spawned.script);
  w.supervisor.spawned[before.indexOf('pnpm test')]?.finish(0);
  await settle();
  await settle();
  const after = w.supervisor.spawned.map((spawned) => spawned.script);
  w.supervisor.spawned[after.lastIndexOf('pnpm e2e')]?.finish(0);
  await settle();
  await settle();
  await settle();
}

describe('PumpService', () => {
  test('[PUMP-BUS-U01] two runs take the two slots, the third and fourth wait in line, and the freed slot goes to the oldest', async () => {
    const w = world();
    const first = await w.request.execute({ source: w.project, suites: [], requester: null });
    const second = await w.request.execute({
      source: w.project,
      suites: ['unit'],
      requester: 'chat-1',
    });
    const third = await w.request.execute({ source: w.project, suites: [], requester: null });
    const fourth = await w.request.execute({ source: w.project, suites: [], requester: null });
    expect([first, second, third, fourth]).toStrictEqual([
      { ok: true, value: testRun(w) },
      {
        ok: true,
        value: testRun(w, {
          id: 't-t3',
          commit: 'foto-2',
          base: null,
          suites: ['unit'],
          requester: 'chat-1',
          slot: 2,
        }),
      },
      {
        ok: true,
        value: testRun(w, {
          id: 't-t5',
          commit: 'foto-3',
          base: null,
          status: 'queued',
          slot: null,
          started: null,
        }),
      },
      {
        ok: true,
        value: testRun(w, {
          id: 't-t6',
          commit: 'foto-4',
          base: null,
          status: 'queued',
          slot: null,
          ahead: 1,
          started: null,
        }),
      },
    ]);
    await settle();
    expect(w.supervisor.spawned.map((spawned) => [spawned.script, spawned.cwd])).toStrictEqual([
      ['pnpm install', slotPath(w, 'tests-loja-1-t2')],
      ['pnpm test', slotPath(w, 'tests-loja-1-t2')],
      ['pnpm install', slotPath(w, 'tests-loja-2-t4')],
      ['pnpm test', slotPath(w, 'tests-loja-2-t4')],
    ]);
    await end(w, 1, 0);
    expect(scripts(w)).toStrictEqual([
      'pnpm install',
      'pnpm test',
      'pnpm install',
      'pnpm test',
      'pnpm e2e',
    ]);
    await end(w, 4, 0);
    expect(
      w.queue.all(w.project).map((run) => [run.id, run.status, run.slot, run.ahead]),
    ).toStrictEqual([
      ['t-t6', 'queued', null, 0],
      ['t-t5', 'running', 1, 0],
      ['t-t3', 'running', 2, 0],
      ['t-t1', 'passed', 1, 0],
    ]);
    expect(w.git.checkouts).toStrictEqual([
      { path: slotPath(w, 'tests-loja-1-t2'), commit: 'foto-3' },
    ]);
  });

  test('[PUMP-BUS-U02] two pumps in the same turn never give one slot to two runs', async () => {
    const w = world();
    await w.enqueue.execute({ source: w.project, suites: [], requester: null, base: null });
    await w.enqueue.execute({ source: w.project, suites: [], requester: null, base: null });
    await w.enqueue.execute({ source: w.project, suites: [], requester: null, base: null });
    w.pump.execute(w.project);
    w.pump.execute(w.project);
    expect(w.queue.busy(w.project)).toStrictEqual([1, 2]);
    expect(w.queue.all(w.project).map((run) => [run.id, run.status, run.slot])).toStrictEqual([
      ['t-t3', 'queued', null],
      ['t-t2', 'running', 2],
      ['t-t1', 'running', 1],
    ]);
  });

  test('[PUMP-BUS-U03] without parallel in the recipe, one run at a time', async () => {
    const w = world(RECIPE.replace('  parallel: 2\n', ''));
    await w.request.execute({ source: w.project, suites: [], requester: null });
    await w.request.execute({ source: w.project, suites: [], requester: null });
    expect(w.queue.all(w.project).map((run) => [run.id, run.status, run.slot])).toStrictEqual([
      ['t-t3', 'queued', null],
      ['t-t1', 'running', 1],
    ]);
  });

  test('[PUMP-BUS-U04] an empty line starts nothing', () => {
    const w = world();
    w.pump.execute(w.project);
    expect(w.queue.all()).toStrictEqual([]);
    expect(w.supervisor.spawned).toStrictEqual([]);
  });

  test('[PUMP-BUS-U05] a second request of the same code runs only the suite that failed, and a third, where all passed, ends without a slot', async () => {
    const w = world(RECIPE.replace('  parallel: 2\n', ''));
    w.git.contents.set(w.project, 'arvore-loja');
    await w.request.execute({ source: w.project, suites: [], requester: null });
    await settle();
    await end(w, scripts(w).lastIndexOf('pnpm test'), 0);
    await end(w, scripts(w).lastIndexOf('pnpm e2e'), 1);
    expect(w.queue.get('t-t1')?.status).toBe('failed');
    await w.request.execute({ source: w.project, suites: [], requester: null });
    await settle();
    expect(scripts(w).filter((script) => script !== 'pnpm install')).toStrictEqual([
      'pnpm test',
      'pnpm e2e',
      'pnpm e2e',
    ]);
    await end(w, scripts(w).lastIndexOf('pnpm e2e'), 0);
    expect(w.queue.get('t-t3')?.status).toBe('passed');
    expect(
      w.queue.get('t-t3')?.results.map((one) => [one.suite, one.status, one.reused]),
    ).toStrictEqual([
      ['unit', 'passed', 't-t1'],
      ['e2e', 'passed', undefined],
    ]);
    const spawned = w.supervisor.spawned.length;
    const third = await w.request.execute({ source: w.project, suites: [], requester: null });
    expect(third.ok && third.value.status).toBe('passed');
    expect(third.ok && third.value.slot).toBeNull();
    expect(third.ok && third.value.results.map((one) => [one.suite, one.reused])).toStrictEqual([
      ['unit', 't-t1'],
      ['e2e', 't-t3'],
    ]);
    expect(w.supervisor.spawned).toHaveLength(spawned);
    expect(w.git.refs).toStrictEqual([]);
  });

  test('[PUMP-BUS-U06] a run waiting in line whose suites passed meanwhile runs none of them when its turn comes', async () => {
    const w = world(RECIPE.replace('  parallel: 2\n', ''));
    w.git.contents.set(w.project, 'arvore-loja');
    await w.request.execute({ source: w.project, suites: [], requester: null });
    await w.request.execute({ source: w.project, suites: ['unit'], requester: 'chat-1' });
    w.git.contents.set(w.project, 'arvore-outra');
    await w.request.execute({ source: w.project, suites: ['unit'], requester: 'chat-2' });
    await settle();
    await end(w, scripts(w).lastIndexOf('pnpm test'), 0);
    await end(w, scripts(w).lastIndexOf('pnpm e2e'), 0);
    await settle();
    await settle();
    await settle();
    await settle();
    await settle();
    expect(w.queue.get('t-t3')?.status).toBe('passed');
    expect(w.queue.get('t-t3')?.results).toStrictEqual([
      { suite: 'unit', status: 'passed', code: 0, seconds: 0, tail: '', reused: 't-t1' },
    ]);
    expect(w.queue.get('t-t4')?.status).toBe('running');
    expect(scripts(w).filter((script) => script !== 'pnpm install')).toStrictEqual([
      'pnpm test',
      'pnpm e2e',
      'pnpm test',
    ]);
  });

  test('[PUMP-BUS-U07] with the limit of tests of the machine, of two projects only the oldest run starts', async () => {
    const w = machineWorld(1);
    await queueIn(w, w.loja);
    await queueIn(w, w.blog);
    w.pump.execute(w.blog);
    expect(lineOf(w)).toStrictEqual([
      ['t-t2', 'queued', null, 'machine'],
      ['t-t1', 'running', 1, undefined],
    ]);
  });

  test('[PUMP-BUS-U08] the oldest run is skipped while its project has no free slot, and the next one starts', async () => {
    const w = machineWorld(2, SINGLE);
    await queueIn(w, w.loja);
    await queueIn(w, w.loja);
    await queueIn(w, w.blog);
    w.pump.execute();
    expect(lineOf(w)).toStrictEqual([
      ['t-t3', 'running', 1, undefined],
      ['t-t2', 'queued', null, 'project'],
      ['t-t1', 'running', 1, undefined],
    ]);
  });

  test('[PUMP-BUS-U09] when a run ends, the one waiting in another project starts', async () => {
    const w = machineWorld(1);
    await w.request.execute({ source: w.loja, suites: [], requester: null });
    await w.request.execute({ source: w.blog, suites: [], requester: null });
    await settle();
    await pass(w);
    expect(lineOf(w)).toStrictEqual([
      ['t-t3', 'running', 1, undefined],
      ['t-t1', 'passed', 1, undefined],
    ]);
  });

  test('[PUMP-BUS-U10] a run that comes out of the cache, without a slot, holds no place of the machine', async () => {
    const w = machineWorld(1, SINGLE);
    w.git.contents.set(w.loja, 'arvore-loja');
    await w.request.execute({ source: w.loja, suites: [], requester: null });
    await settle();
    await pass(w);
    await w.request.execute({ source: w.blog, suites: [], requester: null });
    const cached = await w.request.execute({ source: w.loja, suites: [], requester: null });
    expect(cached.ok && [cached.value.status, cached.value.slot]).toStrictEqual(['passed', null]);
    expect(w.queue.running()).toBe(1);
  });

  test('[PUMP-BUS-U11] the run of the same project ends while the machine stays full: the reason goes from the project to the machine, told without writing the run', async () => {
    const w = machineWorld(3, SINGLE);
    await w.request.execute({ source: w.loja, suites: [], requester: null });
    await w.request.execute({ source: w.loja, suites: [], requester: null });
    await w.request.execute({ source: w.blog, suites: [], requester: null });
    await w.request.execute({ source: w.blog, suites: [], requester: null });
    await settle();
    expect(lineOf(w)).toStrictEqual([
      ['t-t6', 'running', 2, undefined],
      ['t-t4', 'running', 1, undefined],
      ['t-t3', 'queued', null, 'project'],
      ['t-t1', 'running', 1, undefined],
    ]);
    w.limits.write({ tests: 2, sandboxes: null, commands: null });
    const before = heard(w, w.loja, 't-t3');
    w.pump.execute();
    expect(heard(w, w.loja, 't-t3')).toBe(before);
    await pass(w);
    expect(lineOf(w)).toStrictEqual([
      ['t-t6', 'running', 2, undefined],
      ['t-t4', 'running', 1, undefined],
      ['t-t3', 'queued', null, 'machine'],
      ['t-t1', 'passed', 1, undefined],
    ]);
    expect(heard(w, w.loja, 't-t3')).toBe(before + 1);
  });

  test('[PUMP-BUS-U12] the limit of the machine goes up but the project stays full: the reason goes from the machine to the project, and the clients are told', async () => {
    const w = machineWorld(1, SINGLE);
    await queueIn(w, w.blog);
    await queueIn(w, w.loja);
    await queueIn(w, w.loja);
    w.pump.execute();
    expect(lineOf(w)).toStrictEqual([
      ['t-t3', 'queued', null, 'machine'],
      ['t-t2', 'queued', null, 'machine'],
      ['t-t1', 'running', 1, undefined],
    ]);
    const before = heard(w, w.loja, 't-t3');
    w.limits.write({ tests: 2, sandboxes: null, commands: null });
    expect(lineOf(w)).toStrictEqual([
      ['t-t3', 'queued', null, 'project'],
      ['t-t2', 'running', 1, undefined],
      ['t-t1', 'running', 1, undefined],
    ]);
    expect(heard(w, w.loja, 't-t3')).toBe(before + 1);
  });

  test('[PUMP-BUS-U13] the limit of tests edited by hand in machine.yaml counts at the next decision of the queue, without a restart', async () => {
    const w = machineWorld(1);
    await w.request.execute({ source: w.loja, suites: [], requester: null });
    await w.request.execute({ source: w.blog, suites: [], requester: null });
    w.byHand.write({ tests: 2, sandboxes: null, commands: null });
    expect(lineOf(w)).toStrictEqual([
      ['t-t3', 'queued', null, 'machine'],
      ['t-t1', 'running', 1, undefined],
    ]);
    w.pump.execute(w.loja);
    expect(lineOf(w)).toStrictEqual([
      ['t-t3', 'running', 1, undefined],
      ['t-t1', 'running', 1, undefined],
    ]);
  });

  test('[PUMP-BUS-U14] machine.yaml deleted by hand: the queue of one project moves and the run that waited for the machine in another project starts', async () => {
    const w = machineWorld(1);
    await w.request.execute({ source: w.loja, suites: [], requester: null });
    await w.request.execute({ source: w.blog, suites: [], requester: null });
    rmSync(join(w.machineDir, 'machine.yaml'));
    w.pump.execute(w.loja);
    expect(lineOf(w)).toStrictEqual([
      ['t-t3', 'running', 1, undefined],
      ['t-t1', 'running', 1, undefined],
    ]);
    expect(w.queue.machine()).toBeNull();
  });

  test('[PUMP-BUS-U15] a limit lowered by hand stops nothing that runs, and the run that ends gives its place to no one past the new limit', async () => {
    const w = machineWorld(2);
    await w.request.execute({ source: w.loja, suites: [], requester: null });
    await w.request.execute({ source: w.blog, suites: [], requester: null });
    await w.request.execute({ source: w.loja, suites: [], requester: null });
    await settle();
    w.byHand.write({ tests: 1, sandboxes: null, commands: null });
    w.pump.execute();
    expect(lineOf(w)).toStrictEqual([
      ['t-t5', 'queued', null, 'machine'],
      ['t-t3', 'running', 1, undefined],
      ['t-t1', 'running', 1, undefined],
    ]);
    await pass(w);
    expect(lineOf(w)).toStrictEqual([
      ['t-t5', 'queued', null, 'machine'],
      ['t-t3', 'running', 1, undefined],
      ['t-t1', 'passed', 1, undefined],
    ]);
  });
});
