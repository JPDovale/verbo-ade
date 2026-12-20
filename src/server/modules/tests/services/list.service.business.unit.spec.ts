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

/** A hora do relógio parado. */
const AT = '2026-11-26T12:00:00.000Z';

/**
 * A receita do projeto: instala com `pnpm install` (que termina sozinho, com 0), uma porta e os
 * testes: duas vagas, a bateria `unit` (com nome e limite de 60 s) e a `e2e` (o limite padrão).
 */
const RECIPE =
  'version: 1\nsetup:\n  - pnpm install\nrun: pnpm dev\nports:\n  - env: PORT\ntests:\n  parallel: 2\n  suites:\n    - id: unit\n      name: Unitários\n      run: pnpm test\n      timeout: 60\n    - id: e2e\n      run: pnpm e2e\n';

/** A mesma receita, sem os testes. */
const UNTESTED = 'version: 1\nsetup:\n  - pnpm install\nrun: pnpm dev\nports:\n  - env: PORT\n';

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

describe('ListService', () => {
  test('[LIST6-BUS-U01] the board has the slots, the suites and the runs of the project, newest first, with how many of each filter', async () => {
    const w = world();
    const other = world();
    await other.request.execute({ source: other.project, suites: [], requester: null });
    await w.request.execute({ source: w.project, suites: [], requester: null });
    await w.request.execute({ source: w.project, suites: ['e2e'], requester: 'chat-1' });
    expect(w.board.execute(w.project)).toStrictEqual({
      ok: true,
      value: {
        parallel: 2,
        suites: [
          { id: 'unit', name: 'Unitários', run: 'pnpm test', timeout: 60 },
          { id: 'e2e', run: 'pnpm e2e', timeout: 1800 },
        ],
        runs: [
          testRun(w, {
            id: 't-t3',
            commit: 'foto-2',
            base: null,
            suites: ['e2e'],
            requester: 'chat-1',
            slot: 2,
          }),
          testRun(w),
        ],
        total: 2,
        counts: { live: 2, failed: 0, mine: 1, agents: 1 },
      },
    });
  });

  test('[LIST6-BUS-U02] a project without tests has no slots and no suites', () => {
    const w = world(UNTESTED);
    expect(w.board.execute(w.project)).toStrictEqual({
      ok: true,
      value: {
        parallel: 0,
        suites: [],
        runs: [],
        total: 0,
        counts: { live: 0, failed: 0, mine: 0, agents: 0 },
      },
    });
  });

  test('[LIST6-BUS-U03] a broken recipe reads as no tests', () => {
    const w = world('version: 2\n');
    expect(w.board.execute(w.project)).toStrictEqual({
      ok: true,
      value: {
        parallel: 0,
        suites: [],
        runs: [],
        total: 0,
        counts: { live: 0, failed: 0, mine: 0, agents: 0 },
      },
    });
  });

  test('[LIST6-BUS-U04] only the newest runs up to the limit come, with how many the project has in all', async () => {
    const w = world();
    await w.request.execute({ source: w.project, suites: [], requester: null });
    await w.request.execute({ source: w.project, suites: ['e2e'], requester: 'chat-1' });
    await w.request.execute({ source: w.project, suites: ['unit'], requester: null });
    expect(w.board.execute(w.project, 2)).toStrictEqual({
      ok: true,
      value: {
        parallel: 2,
        suites: [
          { id: 'unit', name: 'Unitários', run: 'pnpm test', timeout: 60 },
          { id: 'e2e', run: 'pnpm e2e', timeout: 1800 },
        ],
        runs: [
          testRun(w, {
            id: 't-t5',
            commit: 'foto-3',
            base: null,
            suites: ['unit'],
            status: 'queued',
            slot: null,
            started: null,
          }),
          testRun(w, {
            id: 't-t3',
            commit: 'foto-2',
            base: null,
            suites: ['e2e'],
            requester: 'chat-1',
            slot: 2,
          }),
        ],
        total: 3,
        counts: { live: 3, failed: 0, mine: 2, agents: 1 },
      },
    });
    expect(w.board.execute(w.project, 1)).toStrictEqual({
      ok: true,
      value: {
        parallel: 2,
        suites: [
          { id: 'unit', name: 'Unitários', run: 'pnpm test', timeout: 60 },
          { id: 'e2e', run: 'pnpm e2e', timeout: 1800 },
        ],
        runs: [
          testRun(w, {
            id: 't-t5',
            commit: 'foto-3',
            base: null,
            suites: ['unit'],
            status: 'queued',
            slot: null,
            started: null,
          }),
        ],
        total: 3,
        counts: { live: 3, failed: 0, mine: 2, agents: 1 },
      },
    });
  });

  test('[LIST6-BUS-U05] asked by chats or folders, only their runs come, and the total is theirs', async () => {
    const w = world();
    await w.request.execute({ source: w.project, suites: [], requester: null });
    await w.request.execute({ source: w.project, suites: ['e2e'], requester: 'chat-1' });
    const idsOf = (chats: readonly string[], sources: readonly string[]) => {
      const board = w.board.execute(w.project, 50, { chats, sources });
      return board.ok && [board.value.total, board.value.runs.map((run) => run.requester)];
    };
    expect(idsOf(['chat-1'], [])).toStrictEqual([1, ['chat-1']]);
    expect(idsOf(['chat-2'], [])).toStrictEqual([0, []]);
    expect(idsOf([], [w.project])).toStrictEqual([2, ['chat-1', null]]);
    const byBranch = w.board.execute(w.project, 50, { branches: ['main'] });
    const other = w.board.execute(w.project, 50, { branches: ['outra'] });
    expect([byBranch.ok && byBranch.value.total, other.ok && other.value.total]).toStrictEqual([
      2, 0,
    ]);
  });

  test('[LIST6-BUS-U06] since a moment, folders and branches only match runs from then on; the chat that asked always does', async () => {
    const w = world();
    await w.request.execute({ source: w.project, suites: [], requester: null });
    await w.request.execute({ source: w.project, suites: ['e2e'], requester: 'chat-1' });
    const later = '2026-11-26T12:01:00.000Z';
    const totalOf = (asked: Parameters<typeof w.board.execute>[2]) => {
      const board = w.board.execute(w.project, 50, asked);
      return board.ok && board.value.total;
    };
    expect(totalOf({ sources: [w.project], branches: ['main'], since: later })).toBe(0);
    expect(totalOf({ chats: ['chat-1'], sources: [w.project], since: later })).toBe(1);
    expect(totalOf({ sources: [w.project], since: AT })).toBe(2);
  });

  test('[LIST6-BUS-U07] asked for the live ones, only what runs or waits in the queue comes, with their total', async () => {
    const w = world();
    await w.request.execute({ source: w.project, suites: [], requester: null });
    await w.request.execute({ source: w.project, suites: ['e2e'], requester: 'chat-1' });
    await w.request.execute({ source: w.project, suites: ['unit'], requester: null });
    w.queue.update('t-t1', { status: 'passed', finished: AT });
    const board = w.board.execute(w.project, 50, { live: true });
    expect(board.ok && [board.value.total, board.value.runs.map((run) => run.id)]).toStrictEqual([
      2,
      ['t-t5', 't-t3'],
    ]);
    const all = w.board.execute(w.project, 50, { live: false });
    expect(all.ok && all.value.total).toBe(3);
  });
});
