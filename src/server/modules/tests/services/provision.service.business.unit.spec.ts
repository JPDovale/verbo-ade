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

/** Os comandos que o supervisor rodou, na ordem. */
function scripts(w: World): string[] {
  return w.supervisor.spawned.map((spawned) => spawned.script);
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

describe('ProvisionService', () => {
  test('[PROVIS-BUS-U01] leases the ports, stages the copy, runs the setup and hands back the suites and the recipe', async () => {
    const w = world();
    const slot = slotOf(w);
    const ready = await w.provision.execute(slot);
    expect(ready).toStrictEqual({
      ok: true,
      value: {
        slot: {
          ...slot,
          ports: { PORT: 20000 },
          open: 'PORT',
          prepared: true,
          fingerprint: 'pnpm install | tree:-',
        },
        env: {
          PORT: '20000',
          SANDBOX_ID: 'tests-loja-1-t1',
          SANDBOX_NAME: 'tests-1',
          COMPOSE_PROJECT_NAME: 'verbo-tests-loja-1-t1',
        },
        suites: [
          { id: 'unit', name: 'Unitários', run: 'pnpm test', timeout: 60 },
          { id: 'e2e', run: 'pnpm e2e', timeout: 1800 },
        ],
        recipe: {
          version: 1,
          setup: ['pnpm install'],
          seed: [],
          run: 'pnpm dev',
          ports: [{ env: 'PORT' }],
          env: {},
          copy: [],
          compose: [],
          tests: {
            parallel: 2,
            suites: [
              { id: 'unit', name: 'Unitários', run: 'pnpm test', timeout: 60 },
              { id: 'e2e', run: 'pnpm e2e', timeout: 1800 },
            ],
          },
        },
      },
    });
    expect(scripts(w)).toStrictEqual(['pnpm install']);
  });

  test('[PROVIS-BUS-U02] a recipe that lost its tests is the error', async () => {
    const w = world(UNTESTED);
    expect(await w.provision.execute(slotOf(w))).toStrictEqual({
      ok: false,
      error: { code: 'no-tests', message: 'A receita do projeto não tem mais `tests`.' },
    });
    expect(w.supervisor.spawned).toStrictEqual([]);
  });

  test('[PROVIS-BUS-U03] a project without the recipe is the error', async () => {
    const w = world();
    rmSync(join(w.project, '.verbo/sandbox.yaml'));
    expect(await w.provision.execute(slotOf(w))).toStrictEqual({
      ok: false,
      error: {
        code: 'no-recipe',
        message:
          'O projeto ainda não diz como a aplicação sobe: escreva a receita (.verbo/sandbox.yaml).',
      },
    });
  });

  test('[PROVIS-BUS-U04] a setup that fails is the error', async () => {
    const w = world(RECIPE, { 'pnpm install': 2 });
    expect(await w.provision.execute(slotOf(w))).toStrictEqual({
      ok: false,
      error: {
        code: 'setup-failed',
        message: 'O passo "pnpm install" do setup saiu com o código 2.',
      },
    });
  });

  test('[PROVIS-BUS-U05] a slot that is not recorded is the error', async () => {
    const w = world();
    const slot = slotOf(w);
    w.records.remove(slot.id);
    expect(await w.provision.execute(slot)).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'O sandbox tests-loja-1-t1 não existe.' },
    });
  });

  test('[PROVIS-BUS-U06] the tests env file goes over every other variable, with the slot ports in place', async () => {
    const w = world(
      RECIPE.replace('  parallel: 2\n', '  parallel: 2\n  envFile: .verbo/tests.env\n'),
    );
    writeFileSync(
      join(w.project, '.verbo/tests.env'),
      '# só valores de teste\nNODE_ENV=test\nPORT=1\nAPI_URL=http://localhost:${PORT}/v1\nDB=postgresql://localhost:5432/e2e\n',
    );
    const slot = slotOf(w);
    const ready = await w.provision.execute(slot);
    expect(ready.ok && ready.value.env).toStrictEqual({
      PORT: '1',
      SANDBOX_ID: 'tests-loja-1-t1',
      SANDBOX_NAME: 'tests-1',
      COMPOSE_PROJECT_NAME: 'verbo-tests-loja-1-t1',
      NODE_ENV: 'test',
      API_URL: 'http://localhost:20000/v1',
      DB: 'postgresql://localhost:5432/e2e',
    });
  });

  test('[PROVIS-BUS-U07] a tests env file missing from the project folder is the error', async () => {
    const w = world(
      RECIPE.replace('  parallel: 2\n', '  parallel: 2\n  envFile: .verbo/tests.env\n'),
    );
    const slot = slotOf(w);
    expect(await w.provision.execute(slot)).toStrictEqual({
      ok: false,
      error: {
        code: 'not-found',
        message:
          '.verbo/tests.env: o arquivo de variáveis dos testes não existe na pasta do projeto.',
      },
    });
    expect(scripts(w)).toStrictEqual([]);
  });
});
