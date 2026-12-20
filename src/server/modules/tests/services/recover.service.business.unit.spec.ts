import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { TestRun } from '../../../../shared/schemas/sandbox.schema';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock as RecordedDocker } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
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

describe('RecoverService', () => {
  test('[RECO0-BUS-U01] the runs that were running go back to the line, their slot comes down first, and the line moves again', async () => {
    const before = world();
    await before.request.execute({ source: before.project, suites: [], requester: null });
    await before.request.execute({ source: before.project, suites: ['unit'], requester: 'chat-1' });
    await before.request.execute({ source: before.project, suites: [], requester: null });
    await settle();
    before.supervisor.spawned[1]?.finish(0);
    await settle();
    expect(before.queue.get('t-t1')?.results).toStrictEqual([
      { suite: 'unit', status: 'passed', code: 0, seconds: 0, tail: '' },
    ]);
    before.queue.freeze();
    const after = world(before);
    expect(after.queue.all(after.project).map((run) => [run.id, run.status])).toStrictEqual([
      ['t-t5', 'queued'],
      ['t-t3', 'running'],
      ['t-t1', 'running'],
    ]);
    expect(await after.recover.execute()).toStrictEqual({
      ok: true,
      value: { requeued: ['t-t3', 't-t1'], cancelled: [] },
    });
    expect(after.docker.downed).toStrictEqual([
      `${slotPath(after, 'tests-loja-2-t4')}.docker`,
      `${slotPath(after, 'tests-loja-1-t2')}.docker`,
    ]);
    expect(after.queue.all(after.project)).toStrictEqual([
      testRun(after, {
        id: 't-t5',
        commit: 'foto-3',
        base: null,
        status: 'queued',
        slot: null,
        started: null,
      }),
      testRun(after, {
        id: 't-t3',
        commit: 'foto-2',
        base: null,
        suites: ['unit'],
        requester: 'chat-1',
        slot: 2,
      }),
      testRun(after),
    ]);
    await settle();
    // A `unit` da t-t1 já tinha passado antes de o servidor cair: vem do cache, e a `e2e` roda.
    expect(spawned(after)).toStrictEqual([
      ['pnpm install', slotPath(after, 'tests-loja-1-t2')],
      ['pnpm e2e', slotPath(after, 'tests-loja-1-t2')],
      ['pnpm install', slotPath(after, 'tests-loja-2-t4')],
      ['pnpm test', slotPath(after, 'tests-loja-2-t4')],
    ]);
    expect(after.git.checkouts.slice(-2)).toStrictEqual([
      { path: slotPath(after, 'tests-loja-1-t2'), commit: 'foto-1' },
      { path: slotPath(after, 'tests-loja-2-t4'), commit: 'foto-2' },
    ]);
  });

  test('[RECO0-BUS-U02] a running run that was asked to cancel stays cancelled, and its slot still comes down', async () => {
    const before = world();
    await before.request.execute({ source: before.project, suites: [], requester: null });
    await settle();
    before.queue.cancel('t-t1');
    before.queue.freeze();
    const after = world(before);
    expect(await after.recover.execute()).toStrictEqual({
      ok: true,
      value: { requeued: [], cancelled: ['t-t1'] },
    });
    expect(after.docker.downed).toStrictEqual([`${slotPath(after, 'tests-loja-1-t2')}.docker`]);
    expect(after.queue.get('t-t1')?.status).toBe('cancelled');
    expect(after.queue.cancelled('t-t1')).toBe(true);
    expect(after.queue.waiting()).toStrictEqual([]);
    await settle();
    expect(after.supervisor.spawned).toStrictEqual([]);
  });

  test('[RECO0-BUS-U03] a run without a slot record goes back to the line without downing anything', async () => {
    const at = place();
    const before = world(at);
    await before.request.execute({ source: before.project, suites: [], requester: null });
    before.queue.freeze();
    const after = world(at, new RecordsRepository(new FsAdapter(folder())));
    expect(await after.recover.execute()).toStrictEqual({
      ok: true,
      value: { requeued: ['t-t1'], cancelled: [] },
    });
    expect(after.docker.downed).toStrictEqual([]);
    expect(after.queue.get('t-t1')).toStrictEqual(testRun(after));
  });

  test('[RECO0-BUS-U04] the line of each project waiting moves, even with nothing interrupted', async () => {
    const at = place();
    const before = world(at);
    await before.request.execute({ source: before.project, suites: [], requester: null });
    await before.request.execute({ source: before.project, suites: [], requester: null });
    await before.request.execute({ source: before.project, suites: [], requester: null });
    await settle();
    before.supervisor.spawned[1]?.finish(0);
    before.supervisor.spawned[3]?.finish(0);
    await settle();
    before.supervisor.spawned.slice(4).forEach((command) => command.finish(0));
    await settle();
    expect(before.queue.all(before.project).map((run) => [run.id, run.status])).toStrictEqual([
      ['t-t5', 'running'],
      ['t-t3', 'passed'],
      ['t-t1', 'passed'],
    ]);
    before.queue.update('t-t5', { status: 'queued', slot: null, started: null });
    before.queue.freeze();
    const after = world(at);
    expect(await after.recover.execute()).toStrictEqual({
      ok: true,
      value: { requeued: [], cancelled: [] },
    });
    expect(after.docker.downed).toStrictEqual([]);
    expect(after.queue.get('t-t5')?.status).toBe('running');
    expect(after.queue.get('t-t5')?.slot).toBe(1);
  });

  test('[RECO0-BUS-U05] records that cannot be read are the error, and nothing changes', async () => {
    const at = place();
    const before = world(at);
    await before.request.execute({ source: before.project, suites: [], requester: null });
    before.queue.freeze();
    const broken = { code: 'io-failed', message: 'sem permissão' };
    const records = new RecordsRepository(
      new FaultyMock(new FsAdapter(at.registry), { 'sandboxes.yaml': broken }),
    );
    const after = world(at, records);
    expect(await after.recover.execute()).toStrictEqual({ ok: false, error: broken });
    expect(after.queue.get('t-t1')).toStrictEqual(testRun(after));
    expect(after.docker.downed).toStrictEqual([]);
  });
});
