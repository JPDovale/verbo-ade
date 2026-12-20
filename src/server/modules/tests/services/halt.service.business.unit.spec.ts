import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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
import { EnqueueService } from './enqueue.service';
import { ScopeService } from './scope.service';
import { ExecuteService } from './execute.service';
import { FinishService } from './finish.service';
import { HaltService } from './halt.service';
import { LocateService } from './locate.service';
import { PrimeService } from './prime.service';
import { ProvisionService } from './provision.service';
import { PumpService } from './pump.service';
import { RecoverService } from './recover.service';
import { RequestService } from './request.service';
import { SlotService } from './slot.service';
import { SuiteService } from './suite.service';

import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { LineageService } from './lineage.service';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';
import { RecallService } from './recall.service';
import { RememberService } from './remember.service';
import { StepService } from './step.service';
import { AdmitService } from './admit.service';
const roots: string[] = [];
const supervisors: ScriptedMock[] = [];
const queues: QueueRepository[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-tests-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  // Nada mais vai para o disco, e as baterias de mentira que ficaram rodando terminam aqui.
  queues.splice(0).forEach((queue) => queue.freeze());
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
 * O que sobrevive ao servidor: o projeto `loja` (com a receita e o git, que conhece as fotos
 * `foto-1`…`foto-6`), a pasta das cópias, a dos registros e a de configuração (onde a fila grava).
 */
function place(recipe = RECIPE) {
  const project = join(folder(), 'loja');
  mkdirSync(join(project, '.verbo'), { recursive: true });
  writeFileSync(join(project, '.verbo/sandbox.yaml'), recipe);
  const git = new FixedGit([project], 'Ana Souza', {
    all: ['main', 'foto-1', 'foto-2', 'foto-3', 'foto-4', 'foto-5', 'foto-6'],
    current: 'main',
  });
  return { project, git, copies: folder(), registry: folder(), config: folder() };
}

type Place = ReturnType<typeof place>;

/**
 * Um servidor de pé no lugar dado, com a fila de testes montada como em `testing`: o que só fica na
 * memória (os comandos, o docker, o relógio) é novo a cada um.
 */
function world(at: Place = place(), records = new RecordsRepository(new FsAdapter(at.registry))) {
  const { git, copies } = at;
  const disk = new FsAdapter('/');
  const supervisor = new ScriptedMock({ 'pnpm install': 0 });
  supervisors.push(supervisor);
  const ports = new TableMock();
  const docker = new RecordedDocker();
  const compose = new YamlAdapter();
  const clock = new FixedClock(AT);
  const recipes = new RecipesRepository(disk);
  const runs = new RunsRepository();
  const queue = new QueueRepository(new FsAdapter(at.config));
  queues.push(queue);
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
  const slots = new SlotService(git, new FsAdapter(copies), records, clock);
  const execute = new ExecuteService(slots, provision, battery, finish);
  const pump = new PumpService(queue, recipes, execute, clock);
  const request = new RequestService(
    new EnqueueService(
      git,
      new ScopeService(recipes),
      new AdmitService(git, queue, new RecallService(queue)),
      clock,
    ),
    pump,
    queue,
    new LineageService(records, new ManifestsRepository(new FsAdapter('/')), git),
  );
  const locate = new LocateService(records);
  const recover = new RecoverService(queue, records, docker, pump);
  const halt = new HaltService(queue, runs, locate);
  return { ...at, supervisor, docker, records, runs, queue, request, recover, halt };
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

/** Os comandos que o supervisor rodou, com a pasta de cada um, na ordem. */
function spawned(w: World): string[][] {
  return w.supervisor.spawned.map((command) => [command.script, command.cwd]);
}

describe('HaltService', () => {
  test('[HALT-BUS-U01] stops the commands of the running runs, answers their ids and leaves the disk as it was', async () => {
    const w = world();
    await w.request.execute({ source: w.project, suites: [], requester: null });
    await w.request.execute({ source: w.project, suites: ['unit'], requester: 'chat-1' });
    await w.request.execute({ source: w.project, suites: [], requester: null });
    await settle();
    expect(spawned(w)).toStrictEqual([
      ['pnpm install', slotPath(w, 'tests-loja-1-t2')],
      ['pnpm test', slotPath(w, 'tests-loja-1-t2')],
      ['pnpm install', slotPath(w, 'tests-loja-2-t4')],
      ['pnpm test', slotPath(w, 'tests-loja-2-t4')],
    ]);
    expect(await w.halt.execute()).toStrictEqual(['t-t3', 't-t1']);
    expect(w.supervisor.spawned.slice(0, 4).map((command) => command.stopped)).toStrictEqual([
      false,
      true,
      false,
      true,
    ]);
    await settle();
    expect(new QueueRepository(new FsAdapter(w.config)).all(w.project)).toStrictEqual([
      testRun(w, { id: 't-t5', commit: 'foto-3', status: 'queued', slot: null, started: null }),
      testRun(w, { id: 't-t3', commit: 'foto-2', suites: ['unit'], requester: 'chat-1', slot: 2 }),
      testRun(w),
    ]);
  });

  test('[HALT-BUS-U02] with nothing running it stops nothing, and the queue writes nothing more', async () => {
    const w = world(place(RECIPE.replace('  parallel: 2\n', '')));
    await w.request.execute({ source: w.project, suites: [], requester: null });
    await settle();
    w.supervisor.spawned[1]?.finish(0);
    await settle();
    w.supervisor.spawned[2]?.finish(0);
    await settle();
    expect(w.queue.get('t-t1')?.status).toBe('passed');
    expect(await w.halt.execute()).toStrictEqual([]);
    expect(w.supervisor.spawned.map((command) => command.stopped)).toStrictEqual([
      false,
      false,
      false,
    ]);
    await w.request.execute({ source: w.project, suites: [], requester: null });
    expect(w.queue.all(w.project).map((run) => run.id)).toStrictEqual(['t-t3', 't-t1']);
    expect(
      new QueueRepository(new FsAdapter(w.config)).all(w.project).map((run) => run.id),
    ).toStrictEqual(['t-t1']);
  });

  test('[HALT-BUS-U03] a running run without a slot, or whose slot has no record, has nothing to stop but is still answered', async () => {
    const w = world();
    await w.request.execute({ source: w.project, suites: [], requester: null });
    await settle();
    w.queue.add(testRun(w, { id: 't-solta', slot: null }));
    const blind = new HaltService(
      w.queue,
      w.runs,
      new LocateService(new RecordsRepository(new FsAdapter(folder()))),
    );
    expect(await blind.execute()).toStrictEqual(['t-solta', 't-t1']);
    expect(w.supervisor.spawned.map((command) => command.stopped)).toStrictEqual([false, false]);
    expect(new QueueRepository(new FsAdapter(w.config)).get('t-solta')).toStrictEqual(
      testRun(w, { id: 't-solta', slot: null }),
    );
  });
});
