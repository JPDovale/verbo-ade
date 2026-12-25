import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { FollowService } from '../services/follow.service';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { TestRun } from '../../../../shared/schemas/sandbox.schema';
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

/** Põe uma execução na fila e a marca rodando na vaga 1, como a bomba faz. */
async function started(w: World) {
  await w.enqueue.execute({ source: w.project, suites: [], requester: null, base: null });
  return w.queue.update('t-t1', { status: 'running', slot: 1, started: AT }) ?? testRun(w);
}

describe('ExecuteService', () => {
  test('[EXECUT-BUS-U01] runs the snapshot in its slot from the copy to the end, and keeps the output', async () => {
    const w = world();
    const done = w.execute.execute(await started(w));
    await settle();
    w.supervisor.spawned[1]?.say('unit ok\n');
    await end(w, 1, 0);
    w.supervisor.spawned[2]?.say('e2e ok\n');
    await end(w, 2, 0);
    await done;
    expect(scripts(w)).toStrictEqual(['pnpm install', 'pnpm test', 'pnpm e2e']);
    expect(w.queue.get('t-t1')).toStrictEqual(
      testRun(w, {
        status: 'passed',
        finished: AT,
        results: [
          { suite: 'unit', status: 'passed', code: 0, seconds: 0, tail: 'unit ok\n' },
          { suite: 'e2e', status: 'passed', code: 0, seconds: 0, tail: 'e2e ok\n' },
        ],
      }),
    );
    expect(w.queue.log('t-t1')).toBe(
      '▸ pnpm install\n▸ unit: pnpm test\nunit ok\n▸ unit: código 0\n▸ e2e: pnpm e2e\ne2e ok\n▸ e2e: código 0\n',
    );
    expect(w.git.worktrees).toStrictEqual([
      { path: slotPath(w, 'tests-loja-1-t2'), checkout: { from: 'foto-1', branch: null } },
    ]);
    expect(w.git.refs).toStrictEqual([]);
    expect(w.docker.downed).toStrictEqual([`${slotPath(w, 'tests-loja-1-t2')}.docker`]);
  });

  test('[EXECUT-BUS-U02] a slot that does not come up is an error, with nothing run', async () => {
    const w = world();
    await w.enqueue.execute({ source: w.project, suites: [], requester: null, base: null });
    const run = w.queue.update('t-t1', { commit: 'foto-9', status: 'running', slot: 1 });
    await w.execute.execute(run ?? testRun(w));
    expect(w.queue.get('t-t1')).toStrictEqual(
      testRun(w, {
        commit: 'foto-9',
        tree: 'arvore-1',
        base: null,
        status: 'error',
        started: null,
        finished: AT,
        error: 'A worktree não nasceu: foto-9?',
      }),
    );
    expect(w.supervisor.spawned).toStrictEqual([]);
    expect(w.git.refs).toStrictEqual([]);
  });

  test('[EXECUT-BUS-U03] a copy that does not get ready is an error, with the setup output kept', async () => {
    const w = world(RECIPE, { 'pnpm install': 1 });
    await w.execute.execute(await started(w));
    expect(w.queue.get('t-t1')).toStrictEqual(
      testRun(w, {
        status: 'error',
        finished: AT,
        error: 'O passo "pnpm install" do setup saiu com o código 1.',
      }),
    );
    expect(w.queue.log('t-t1')).toBe('▸ pnpm install\n');
    expect(w.docker.downed).toStrictEqual([]);
  });

  test('[EXECUT-BUS-U04] a run without a slot runs in slot 1', async () => {
    const w = world();
    await w.enqueue.execute({ source: w.project, suites: [], requester: null, base: null });
    const run = w.queue.update('t-t1', { status: 'running' });
    const done = w.execute.execute(run ?? testRun(w));
    await settle();
    await end(w, 1, 0);
    await end(w, 2, 0);
    await done;
    expect(w.git.worktrees.map((worktree) => worktree.path)).toStrictEqual([
      slotPath(w, 'tests-loja-1-t2'),
    ]);
    expect(w.queue.get('t-t1')?.status).toBe('passed');
  });
});
