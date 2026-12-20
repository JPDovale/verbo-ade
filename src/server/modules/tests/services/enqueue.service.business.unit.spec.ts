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
 * A receita com três baterias, duas que aceitam caminhos (`unit` e `lint`, com `paths`) e a `e2e`,
 * que não aceita.
 */
const SCOPED =
  'version: 1\nsetup:\n  - pnpm install\nrun: pnpm dev\nports:\n  - env: PORT\ntests:\n  parallel: 2\n  suites:\n    - id: unit\n      name: Unitários\n      run: pnpm test\n      paths: pnpm vitest run $VERBO_PATHS\n      timeout: 60\n    - id: e2e\n      run: pnpm e2e\n    - id: lint\n      run: pnpm lint\n      paths: pnpm oxlint $VERBO_PATHS\n';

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

describe('EnqueueService', () => {
  test('[ENQUEU-BUS-U01] queues a snapshot of the folder with every suite, without starting it', async () => {
    const w = world();
    expect(
      await w.enqueue.execute({ source: w.project, suites: [], requester: null, base: null }),
    ).toStrictEqual({
      ok: true,
      value: testRun(w, { status: 'queued', slot: null, started: null }),
    });
    expect(w.git.refs).toStrictEqual(['tests/t-t1']);
    expect(w.supervisor.spawned).toStrictEqual([]);
  });

  test('[ENQUEU-BUS-U02] a folder inside the project tests the project, with the suites asked and who asked', async () => {
    const w = world();
    const source = join(w.project, 'apps/web');
    await w.enqueue.execute({ source: w.project, suites: [], requester: null, base: null });
    expect(
      await w.enqueue.execute({ source, suites: ['e2e'], requester: 'chat-7', base: null }),
    ).toStrictEqual({
      ok: true,
      value: testRun(w, {
        id: 't-t2',
        source,
        commit: 'foto-2',
        base: null,
        suites: ['e2e'],
        requester: 'chat-7',
        status: 'queued',
        slot: null,
        ahead: 1,
        started: null,
      }),
    });
    expect(w.git.refs).toStrictEqual(['tests/t-t1', 'tests/t-t2']);
  });

  test('[ENQUEU-BUS-U03] a project without tests in the recipe queues nothing', async () => {
    const w = world(UNTESTED);
    expect(
      await w.enqueue.execute({ source: w.project, suites: [], requester: null, base: null }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'no-tests',
        message:
          'O projeto ainda não diz quais são os testes: escreva `tests` em .verbo/sandbox.yaml.',
      },
    });
    expect(w.git.refs).toStrictEqual([]);
    expect(w.queue.all()).toStrictEqual([]);
  });

  test('[ENQUEU-BUS-U04] suites the recipe does not have are refused, naming the ones it has', async () => {
    const w = world();
    expect(
      await w.enqueue.execute({
        source: w.project,
        suites: ['unit', 'lint', 'smoke'],
        requester: null,
        base: null,
      }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'unknown-suite',
        message: 'Baterias que o projeto não tem: lint, smoke. As que tem: unit, e2e.',
      },
    });
    expect(w.queue.all()).toStrictEqual([]);
  });

  test('[ENQUEU-BUS-U05] a folder outside a repository is refused', async () => {
    const w = world();
    const outside = folder();
    expect(
      await w.enqueue.execute({ source: outside, suites: [], requester: null, base: null }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'not-a-repository', message: `${outside} não está num repositório git.` },
    });
  });

  test('[ENQUEU-BUS-U06] a broken recipe is refused with what is wrong in it', async () => {
    const w = world('version: 1\nrun: pnpm dev\nports: []\n');
    expect(
      await w.enqueue.execute({ source: w.project, suites: [], requester: null, base: null }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-recipe',
        message: '.verbo/sandbox.yaml: ports: Too small: expected array to have >=1 items',
      },
    });
  });

  test('[ENQUEU-BUS-U07] the base the request brings goes into the run', async () => {
    const w = world();
    expect(
      await w.enqueue.execute({
        source: w.project,
        suites: ['unit'],
        requester: null,
        base: 'features',
      }),
    ).toStrictEqual({
      ok: true,
      value: testRun(w, {
        base: 'features',
        suites: ['unit'],
        status: 'queued',
        slot: null,
        started: null,
      }),
    });
  });

  test('[ENQUEU-BUS-U08] the run keeps the tree of the snapshot, and fresh only when it is asked', async () => {
    const w = world();
    w.git.contents.set(w.project, 'arvore-loja');
    const plain = await w.enqueue.execute({
      source: w.project,
      suites: [],
      requester: null,
      base: null,
    });
    const fresh = await w.enqueue.execute({
      source: w.project,
      suites: [],
      requester: null,
      base: null,
      fresh: true,
    });
    expect(plain.ok && [plain.value.tree, plain.value.fresh]).toStrictEqual([
      'arvore-loja',
      undefined,
    ]);
    expect(fresh.ok && [fresh.value.tree, fresh.value.fresh]).toStrictEqual(['arvore-loja', true]);
  });

  test('[ENQUEU-BUS-U09] without paths, a recipe whose suites accept paths queues as today, without paths nor pathless', async () => {
    const w = world(SCOPED);
    expect(
      await w.enqueue.execute({ source: w.project, suites: [], requester: null, base: null }),
    ).toStrictEqual({
      ok: true,
      value: testRun(w, {
        suites: ['unit', 'e2e', 'lint'],
        status: 'queued',
        slot: null,
        started: null,
      }),
    });
    expect(
      await w.enqueue.execute({
        source: w.project,
        suites: ['e2e'],
        requester: null,
        base: null,
        paths: [],
      }),
    ).toStrictEqual({
      ok: true,
      value: testRun(w, {
        id: 't-t2',
        commit: 'foto-2',
        suites: ['e2e'],
        status: 'queued',
        slot: null,
        ahead: 1,
        started: null,
      }),
    });
  });

  test('[ENQUEU-BUS-U10] with paths and no suites, only the suites that accept paths run, the others go to pathless', async () => {
    const w = world(SCOPED);
    expect(
      await w.enqueue.execute({
        source: w.project,
        suites: [],
        requester: null,
        base: null,
        paths: ['src/b.spec.ts', './src/a//', 'src/b.spec.ts'],
      }),
    ).toStrictEqual({
      ok: true,
      value: testRun(w, {
        suites: ['unit', 'lint'],
        paths: ['src/a', 'src/b.spec.ts'],
        pathless: ['e2e'],
        status: 'queued',
        slot: null,
        started: null,
      }),
    });
  });

  test('[ENQUEU-BUS-U11] with paths and suites that all accept them, only those run, with nothing in pathless', async () => {
    const w = world(SCOPED);
    expect(
      await w.enqueue.execute({
        source: w.project,
        suites: ['lint'],
        requester: null,
        base: null,
        paths: ['src/**/*.spec.ts'],
      }),
    ).toStrictEqual({
      ok: true,
      value: testRun(w, {
        suites: ['lint'],
        paths: ['src/**/*.spec.ts'],
        status: 'queued',
        slot: null,
        started: null,
      }),
    });
  });

  test('[ENQUEU-BUS-U12] with paths, asking a suite without paths in the recipe is refused, naming the ones that accept', async () => {
    const w = world(SCOPED);
    expect(
      await w.enqueue.execute({
        source: w.project,
        suites: ['unit', 'e2e'],
        requester: null,
        base: null,
        paths: ['src/a.spec.ts'],
      }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'paths-unsupported',
        message:
          'Baterias que não aceitam caminhos (sem `paths` na receita): e2e. As que aceitam: unit, lint.',
      },
    });
    expect(w.git.refs).toStrictEqual([]);
    expect(w.queue.all()).toStrictEqual([]);
  });

  test('[ENQUEU-BUS-U13] with paths, a project without a suite that accepts them is refused, saying how to accept', async () => {
    const w = world();
    expect(
      await w.enqueue.execute({
        source: w.project,
        suites: [],
        requester: null,
        base: null,
        paths: ['src/a.spec.ts'],
      }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'paths-unsupported',
        message:
          'Nenhuma bateria do projeto aceita caminhos: escreva `paths` (o comando que roda a bateria só sobre os caminhos, que chegam em VERBO_PATHS) na bateria, em .verbo/sandbox.yaml.',
      },
    });
    expect(w.git.refs).toStrictEqual([]);
  });

  test('[ENQUEU-BUS-U14] an invalid path is refused before the snapshot, which is not taken', async () => {
    const w = world(SCOPED);
    expect(
      await w.enqueue.execute({
        source: w.project,
        suites: [],
        requester: null,
        base: null,
        paths: ['src/a.spec.ts', '../fora'],
      }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-paths',
        message:
          'Caminho recusado: "../fora" sai da cópia (tem um segmento ..). Os caminhos são relativos à raiz da cópia testada.',
      },
    });
    expect(w.git.refs).toStrictEqual([]);
    expect(w.queue.all()).toStrictEqual([]);
  });
});
