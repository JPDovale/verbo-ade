import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { FollowService } from '../services/follow.service';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { parse } from 'yaml';
import { recipeStored } from '../../../../shared/schemas/sandbox.schema';
import type { Recipe, SandboxRecord, TestRun } from '../../../../shared/schemas/sandbox.schema';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock as RecordedDocker } from '../../../shared/providers/containers/mocks/recorded.mock';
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
import { GrantsRepository } from '../../approvals/repositories/grants.repository';
import { ExposeService } from '../../approvals/services/expose.service';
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
    recipes,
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

/** Grava a vaga 1 do projeto (`tests-loja-1-t1`, já com a pasta), com os campos dados. */
function slotOf(w: World, fields: Partial<SandboxRecord> = {}): SandboxRecord {
  const record: SandboxRecord = {
    id: 'tests-loja-1-t1',
    project: w.project,
    name: 'tests-1',
    path: join(w.copies, 'tests-loja-1-t1'),
    from: 'foto-1',
    branch: null,
    ports: {},
    open: null,
    prepared: false,
    created: AT,
    kind: 'slot',
    ...fields,
  };
  mkdirSync(record.path, { recursive: true });
  w.records.put(record);
  return record;
}

/** A receita do projeto, como a vaga pronta a tem (a mesma que o `world` grava). */
const READY_RECIPE: Recipe = recipeStored.schema.parse(parse(RECIPE));

/** As baterias da receita, como a vaga pronta as tem. */
const SUITES = [
  { id: 'unit', name: 'Unitários', run: 'pnpm test', timeout: 60 },
  { id: 'e2e', run: 'pnpm e2e', timeout: 1800 },
];

describe('BatteryService', () => {
  test('[BATTER-BUS-U01] runs the suites one after the other, records each result and downs the containers', async () => {
    const w = world();
    const slot = slotOf(w);
    const run = testRun(w);
    expect(w.queue.add(run)).toStrictEqual({ ok: true, value: run });
    const outcome = w.battery.execute(run, { slot, env: {}, suites: SUITES, recipe: READY_RECIPE });
    await end(w, 0, 0);
    expect(scripts(w)).toStrictEqual(['pnpm test', 'pnpm e2e']);
    expect(w.queue.get('t-t1')?.results).toStrictEqual([
      { suite: 'unit', status: 'passed', code: 0, seconds: 0, tail: '' },
    ]);
    expect(w.docker.downed).toStrictEqual([]);
    await end(w, 1, 0);
    expect(await outcome).toStrictEqual({ status: 'passed' });
    expect(w.queue.get('t-t1')?.results).toStrictEqual([
      { suite: 'unit', status: 'passed', code: 0, seconds: 0, tail: '' },
      { suite: 'e2e', status: 'passed', code: 0, seconds: 0, tail: '' },
    ]);
    expect(w.docker.downed).toStrictEqual([`${slot.path}.docker`]);
  });

  test('[BATTER-BUS-U02] a suite that fails does not stop the next one, and the run fails', async () => {
    const w = world();
    const slot = slotOf(w);
    const run = testRun(w);
    expect(w.queue.add(run)).toStrictEqual({ ok: true, value: run });
    const outcome = w.battery.execute(run, { slot, env: {}, suites: SUITES, recipe: READY_RECIPE });
    await end(w, 0, 1);
    await end(w, 1, 0);
    expect(await outcome).toStrictEqual({ status: 'failed' });
    expect(w.queue.get('t-t1')?.results.map((result) => result.status)).toStrictEqual([
      'failed',
      'passed',
    ]);
  });

  test('[BATTER-BUS-U03] a cancel asked during a suite skips the ones left', async () => {
    const w = world();
    const slot = slotOf(w);
    const run = testRun(w);
    expect(w.queue.add(run)).toStrictEqual({ ok: true, value: run });
    const outcome = w.battery.execute(run, { slot, env: {}, suites: SUITES, recipe: READY_RECIPE });
    w.queue.cancel('t-t1');
    await end(w, 0, null);
    expect(await outcome).toStrictEqual({ status: 'cancelled' });
    expect(scripts(w)).toStrictEqual(['pnpm test']);
    expect(w.queue.get('t-t1')?.results).toStrictEqual([
      { suite: 'unit', status: 'failed', code: null, seconds: 0, tail: '' },
      { suite: 'e2e', status: 'skipped', code: null, seconds: 0, tail: '' },
    ]);
    expect(w.docker.downed).toStrictEqual([`${slot.path}.docker`]);
  });

  test('[BATTER-BUS-U04] a suite the recipe no longer has is skipped, and the run fails', async () => {
    const w = world();
    const slot = slotOf(w);
    const run = testRun(w);
    expect(w.queue.add(run)).toStrictEqual({ ok: true, value: run });
    const outcome = w.battery.execute(run, {
      slot,
      env: {},
      suites: SUITES.slice(1),
      recipe: READY_RECIPE,
    });
    await end(w, 0, 0);
    expect(await outcome).toStrictEqual({ status: 'failed' });
    expect(w.queue.get('t-t1')?.results).toStrictEqual([
      { suite: 'unit', status: 'skipped', code: null, seconds: 0, tail: '' },
      { suite: 'e2e', status: 'passed', code: 0, seconds: 0, tail: '' },
    ]);
  });

  test('[BATTER-BUS-U05] a suite that does not start is the error, and the containers still go down', async () => {
    const w = world(RECIPE, {}, ['pnpm test']);
    const slot = slotOf(w);
    const run = testRun(w);
    expect(w.queue.add(run)).toStrictEqual({ ok: true, value: run });
    expect(
      await w.battery.execute(run, { slot, env: {}, suites: SUITES, recipe: READY_RECIPE }),
    ).toStrictEqual({
      status: 'error',
      error: 'Não deu para rodar: pnpm test',
    });
    expect(w.queue.get('t-t1')?.results).toStrictEqual([]);
    expect(w.docker.downed).toStrictEqual([`${slot.path}.docker`]);
  });

  test('[BATTER-BUS-U06] each suite gets the base of the code in VERBO_BASE, over the slot env', async () => {
    const w = world();
    const slot = slotOf(w);
    const run = testRun(w, { base: 'features' });
    w.queue.add(run);
    const outcome = w.battery.execute(run, {
      slot,
      env: { PORT: '20001', VERBO_BASE: 'velha' },
      suites: SUITES,
      recipe: READY_RECIPE,
    });
    await end(w, 0, 0);
    await end(w, 1, 0);
    expect(await outcome).toStrictEqual({ status: 'passed' });
    expect(w.supervisor.spawned.map((spawned) => spawned.env)).toStrictEqual([
      {
        FORCE_COLOR: '1',
        CLICOLOR_FORCE: '1',
        COMPOSE_ANSI: 'always',
        PORT: '20001',
        VERBO_BASE: 'features',
      },
      {
        FORCE_COLOR: '1',
        CLICOLOR_FORCE: '1',
        COMPOSE_ANSI: 'always',
        PORT: '20001',
        VERBO_BASE: 'features',
      },
    ]);
  });

  test('[BATTER-BUS-U07] a run without a base leaves the slot env as it is', async () => {
    const w = world();
    const slot = slotOf(w);
    const run = testRun(w);
    w.queue.add(run);
    const outcome = w.battery.execute(run, {
      slot,
      env: { PORT: '20001' },
      suites: SUITES,
      recipe: READY_RECIPE,
    });
    await end(w, 0, 0);
    await end(w, 1, 0);
    expect(await outcome).toStrictEqual({ status: 'passed' });
    expect(w.supervisor.spawned.map((spawned) => spawned.env)).toStrictEqual([
      { FORCE_COLOR: '1', CLICOLOR_FORCE: '1', COMPOSE_ANSI: 'always', PORT: '20001' },
      { FORCE_COLOR: '1', CLICOLOR_FORCE: '1', COMPOSE_ANSI: 'always', PORT: '20001' },
    ]);
  });

  test('[BATTER-BUS-U08] each suite of a branch the person approved items on gets them in VERBO_APPROVALS; another branch, not', async () => {
    const w = world();
    const approvals = new GrantsRepository(new FsAdapter(folder()));
    approvals.add(w.project, 'main', {
      by: 'ana-souza',
      at: AT,
      chat: 'polaris-1',
      items: ['a.spec.ts [testes-preservacao] spec apagado'],
    });
    const battery = new BatteryService(
      new StepService(w.suite, w.queue, new RecallService(w.queue), new RememberService(w.queue)),
      w.queue,
      w.docker,
      new ExposeService(w.git, approvals),
    );
    const slot = slotOf(w);
    const run = testRun(w);
    w.queue.add(run);
    const outcome = battery.execute(run, { slot, env: {}, suites: SUITES, recipe: READY_RECIPE });
    // As aprovações são lidas do git antes da primeira bateria subir.
    await settle();
    await end(w, 0, 0);
    await end(w, 1, 0);
    expect(await outcome).toStrictEqual({ status: 'passed' });
    const given = w.supervisor.spawned.map((spawned) => spawned.env['VERBO_APPROVALS']);
    expect(given).toHaveLength(2);
    expect(given[1]).toBe(given[0]);
    expect(JSON.parse(readFileSync(String(given[0]), 'utf8'))).toStrictEqual({
      version: 1,
      project: w.project,
      branch: 'main',
      items: ['a.spec.ts [testes-preservacao] spec apagado'],
      approvals: [
        {
          by: 'ana-souza',
          at: AT,
          chat: 'polaris-1',
          items: ['a.spec.ts [testes-preservacao] spec apagado'],
        },
      ],
    });
    const other = testRun(w, { id: 't-t2', branch: 'feat/outra', commit: 'foto-2' });
    w.queue.add(other);
    const second = battery.execute(other, {
      slot,
      env: {},
      suites: SUITES,
      recipe: READY_RECIPE,
    });
    await settle();
    await end(w, 2, 0);
    await end(w, 3, 0);
    await second;
    expect(
      w.supervisor.spawned.slice(2).map((spawned) => spawned.env['VERBO_APPROVALS']),
    ).toStrictEqual([undefined, undefined]);
  });

  test('[BATTER-BUS-U09] a run limited to paths runs the paths command of each suite, with the paths in VERBO_PATHS, one per line', async () => {
    const w = world();
    const slot = slotOf(w);
    const run = testRun(w, { base: 'features', paths: ['src/a', 'src/b.spec.ts'] });
    w.queue.add(run);
    const outcome = w.battery.execute(run, {
      slot,
      env: { PORT: '20001' },
      suites: [
        { id: 'unit', run: 'pnpm test', paths: 'pnpm vitest run $VERBO_PATHS', timeout: 60 },
        { id: 'e2e', run: 'pnpm e2e', paths: 'pnpm playwright test $VERBO_PATHS', timeout: 1800 },
      ],
      recipe: READY_RECIPE,
    });
    await end(w, 0, 0);
    await end(w, 1, 0);
    expect(await outcome).toStrictEqual({ status: 'passed' });
    expect(scripts(w)).toStrictEqual([
      'pnpm vitest run $VERBO_PATHS',
      'pnpm playwright test $VERBO_PATHS',
    ]);
    expect(w.supervisor.spawned.map((spawned) => spawned.env)).toStrictEqual([
      {
        FORCE_COLOR: '1',
        CLICOLOR_FORCE: '1',
        COMPOSE_ANSI: 'always',
        PORT: '20001',
        VERBO_BASE: 'features',
        VERBO_PATHS: 'src/a\nsrc/b.spec.ts',
      },
      {
        FORCE_COLOR: '1',
        CLICOLOR_FORCE: '1',
        COMPOSE_ANSI: 'always',
        PORT: '20001',
        VERBO_BASE: 'features',
        VERBO_PATHS: 'src/a\nsrc/b.spec.ts',
      },
    ]);
  });

  test('[BATTER-BUS-U10] a run limited to paths whose suites no longer accept them skips them all, and fails', async () => {
    const w = world();
    const slot = slotOf(w);
    const run = testRun(w, { paths: ['src/a'] });
    w.queue.add(run);
    expect(
      await w.battery.execute(run, { slot, env: {}, suites: SUITES, recipe: READY_RECIPE }),
    ).toStrictEqual({ status: 'failed' });
    expect(w.queue.get('t-t1')?.results).toStrictEqual([
      { suite: 'unit', status: 'skipped', code: null, seconds: 0, tail: '' },
      { suite: 'e2e', status: 'skipped', code: null, seconds: 0, tail: '' },
    ]);
    expect(scripts(w)).toStrictEqual([]);
  });
});
