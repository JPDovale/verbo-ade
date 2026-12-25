import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { FollowService } from '../services/follow.service';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { afterEach, describe, expect, test } from 'vitest';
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
import { BatteryService } from '../services/battery.service';
import { CancelService } from '../services/cancel.service';
import { EnqueueService } from '../services/enqueue.service';
import { ScopeService } from '../services/scope.service';
import { ExecuteService } from '../services/execute.service';
import { FinishService } from '../services/finish.service';
import { ListService } from '../services/list.service';
import { LocateService } from '../services/locate.service';
import { LogService } from '../services/log.service';
import { PrimeService } from '../services/prime.service';
import { ProvisionService } from '../services/provision.service';
import { PumpService } from '../services/pump.service';
import { RequestService } from '../services/request.service';
import { SlotService } from '../services/slot.service';
import { SuiteService } from '../services/suite.service';
import { TestToolsService } from '../services/test-tools.service';
import { WaitService } from '../services/wait.service';
import { CancelHandler } from './cancel.handler';
import { ListHandler } from './list.handler';
import { LogHandler } from './log.handler';
import { RunHandler } from './run.handler';

import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { LineageService } from '../services/lineage.service';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';
import { RecallService } from '../services/recall.service';
import { RememberService } from '../services/remember.service';
import { StepService } from '../services/step.service';
import { AdmitService } from '../services/admit.service';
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
    listHandler: new ListHandler(board),
    runHandler: new RunHandler(request),
    cancelHandler: new CancelHandler(cancel),
    logHandler: new LogHandler(log),
  };
}

describe('ListHandler (validation)', () => {
  test('[LIST5-VAL-U01] refuses an input without the project', async () => {
    expect(await dispatch(world().listHandler, {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'project: Invalid input: expected string, received undefined',
      },
    });
  });

  test('[LIST5-VAL-U02] refuses a project that is not an absolute path', async () => {
    expect(await dispatch(world().listHandler, { project: 'loja' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'project: Use o caminho absoluto da pasta do projeto.',
      },
    });
  });

  test('[LIST5-VAL-U03] refuses keys the contract does not know', async () => {
    const w = world();
    expect(await dispatch(w.listHandler, { project: w.project, all: true })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "all"' },
    });
  });

  test('[LIST5-VAL-U04] refuses a limit below one, broken or above ten thousand', async () => {
    const w = world();
    expect(await dispatch(w.listHandler, { project: w.project, limit: 0 })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'limit: Too small: expected number to be >=1' },
    });
    expect(await dispatch(w.listHandler, { project: w.project, limit: 1.5 })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'limit: Invalid input: expected int, received number',
      },
    });
    expect(await dispatch(w.listHandler, { project: w.project, limit: 10_001 })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'limit: Too big: expected number to be <=10000' },
    });
    expect(await dispatch(w.listHandler, { project: w.project, limit: '5' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'limit: Invalid input: expected number, received string',
      },
    });
  });

  test('[LIST5-VAL-U05] refuses a live that is not a boolean', async () => {
    const w = world();
    expect(await dispatch(w.listHandler, { project: w.project, live: 'yes' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'live: Invalid input: expected boolean, received string',
      },
    });
  });
});
