import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { FollowService } from '../services/follow.service';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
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

/** A bateria `unit` da receita. */
const UNIT = { id: 'unit', name: 'Unitários', run: 'pnpm test', timeout: 60 };

describe('SuiteService', () => {
  test('[SUITE-BUS-U01] runs the suite in the slot with its time limit, and code 0 passes', async () => {
    const w = world();
    const slot = slotOf(w);
    w.runs.append(slot.id, '▸ pnpm install\n');
    const result = w.suite.execute(slot, UNIT, { PORT: '20000' });
    await settle();
    expect(
      w.supervisor.spawned.map((spawned) => [
        spawned.script,
        spawned.cwd,
        spawned.env,
        spawned.limit,
      ]),
    ).toStrictEqual([['pnpm test', slot.path, { PORT: '20000' }, 60]]);
    expect(w.runs.current(slot.id) === undefined).toBe(false);
    w.supervisor.spawned[0]?.say('12 passed\n');
    w.supervisor.spawned[0]?.finish(0);
    expect(await result).toStrictEqual({
      ok: true,
      value: { suite: 'unit', status: 'passed', code: 0, seconds: 0, tail: '12 passed\n' },
    });
    expect(w.runs.current(slot.id)).toBe(undefined);
    expect(w.runs.log(slot.id)).toBe(
      '▸ pnpm install\n▸ unit: pnpm test\n12 passed\n▸ unit: código 0\n',
    );
  });

  test('[SUITE-BUS-U02] another code fails', async () => {
    const w = world();
    const slot = slotOf(w);
    const result = w.suite.execute(slot, UNIT, {});
    w.supervisor.spawned[0]?.say('1 failed\n');
    w.supervisor.spawned[0]?.finish(3);
    expect(await result).toStrictEqual({
      ok: true,
      value: { suite: 'unit', status: 'failed', code: 3, seconds: 0, tail: '1 failed\n' },
    });
    expect(w.runs.log(slot.id)).toBe('▸ unit: pnpm test\n1 failed\n▸ unit: código 3\n');
  });

  test('[SUITE-BUS-U03] a suite stopped for passing its limit is a timeout', async () => {
    const w = world();
    const slot = slotOf(w);
    const result = w.suite.execute(slot, UNIT, {});
    w.supervisor.spawned[0]?.say('still running\n');
    w.supervisor.spawned[0]?.expire();
    expect(await result).toStrictEqual({
      ok: true,
      value: { suite: 'unit', status: 'timeout', code: null, seconds: 0, tail: 'still running\n' },
    });
    expect(w.runs.log(slot.id)).toBe(
      '▸ unit: pnpm test\nstill running\n▸ unit: passou do limite\n',
    );
  });

  test('[SUITE-BUS-U04] only the end of a long output goes in the result', async () => {
    const w = world();
    const slot = slotOf(w);
    const result = w.suite.execute(slot, UNIT, {});
    w.supervisor.spawned[0]?.say(`${'a'.repeat(1000)}${'b'.repeat(6000)}`);
    w.supervisor.spawned[0]?.finish(1);
    expect(await result).toStrictEqual({
      ok: true,
      value: { suite: 'unit', status: 'failed', code: 1, seconds: 0, tail: 'b'.repeat(6000) },
    });
  });

  test('[SUITE-BUS-U05] a suite that does not even start is the error', async () => {
    const w = world(RECIPE, {}, ['pnpm test']);
    const slot = slotOf(w);
    expect(await w.suite.execute(slot, UNIT, {})).toStrictEqual({
      ok: false,
      error: { code: 'spawn-failed', message: 'Não deu para rodar: pnpm test' },
    });
    expect(w.runs.log(slot.id)).toBe('▸ unit: pnpm test\n');
  });

  test('[SUITE-BUS-U90] the end of the output that goes into the result is clean, without colors', async () => {
    const w = world();
    const slot = slotOf(w);
    const result = w.suite.execute(slot, UNIT, {});
    await settle();
    w.supervisor.spawned[0]?.say(
      `${String.fromCharCode(27)}[31mfalhou${String.fromCharCode(27)}[0m\r\n`,
    );
    w.supervisor.spawned[0]?.finish(1);
    const done = await result;
    expect(done.ok && done.value.tail).toBe('falhou\n');
  });
});
