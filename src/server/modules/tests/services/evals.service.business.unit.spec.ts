import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { FollowService } from './follow.service';
import { GuardService } from '../../sandboxes/services/guard.service';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { EvalsService } from './evals.service';
import { GroundService } from './ground.service';
import { GrantsRepository } from '../../approvals/repositories/grants.repository';
import { ExposeService } from '../../approvals/services/expose.service';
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
import { QueueRepository } from '../../tests/repositories/queue.repository';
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
import { CheckService } from './check.service';
import { RoundService } from './round.service';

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
  const dir = mkdtempSync(join(tmpdir(), 'verbo-agents-evals-'));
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
  const project = join(folder(), "loja d'ana");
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

/** O agente dev, com os evals dados. */
function dev(evals: Agent['evals']): Agent {
  return {
    slug: 'dev',
    name: 'Dev',
    description: '',
    runtime: {
      provider: 'claude-code',
      model: 'claude-opus-5-5',
      effort: 'high',
      permissionMode: 'acceptEdits',
      allowedTools: [],
      disallowedTools: [],
    },
    systemPrompt: '',
    evals,
  };
}

/**
 * O projeto da fila de testes, com o agente dev e os scripts lint.sh (pelo node, no shebang) e
 * tipos.sh (sem shebang); os scripts rodam num supervisor de mentira só deles.
 */
function judge(broken: readonly string[] = [], recording = false) {
  const w = world(RECIPE, { 'pnpm install': 0 }, broken);
  const scriptsDir = join(w.project, '.verbo/agents/dev/evals');
  mkdirSync(scriptsDir, { recursive: true });
  writeFileSync(join(scriptsDir, 'lint.sh'), '#!/usr/bin/env node\nconsole.log("ok")\n');
  writeFileSync(join(scriptsDir, 'tipos.sh'), 'tsc --noEmit\n');
  const scripted = new ScriptedMock();
  supervisors.push(scripted);
  // Gravando (`recording`), a conferência guarda cada rodada na fila de testes.
  const rounds = new Map([[true, new RoundService(w.queue, w.git, w.clock)]]);
  const evals = new EvalsService(
    new DefinitionsRepository(new FsAdapter(scriptsDir), new FsAdapter('/')),
    scripted,
    new CheckService(w.request, w.wait, rounds.get(recording)),
    new GroundService(new GuardService(new GitMock([]))),
  );
  return { w, scriptsDir, scripted, evals };
}

describe('EvalsService', () => {
  test('[AGEVAL-BUS-U01] the scripts run one after the other in the folder of the work, each file with its time', async () => {
    const { w, scriptsDir, scripted, evals } = judge();
    const agent = dev([
      { name: 'Lint', script: 'evals/lint.sh' },
      { name: 'Tipos', script: 'evals/tipos.sh', timeout: 3 },
    ]);
    const results = evals.execute(
      agent,
      { cwd: '/copias/busca', project: w.project, base: null },
      'tarefa',
    );
    await settle();
    scripted.spawned[0]?.say('tudo certo\n');
    scripted.spawned[0]?.finish(0);
    await settle();
    scripted.spawned[1]?.say('a.ts(3): erro\n');
    scripted.spawned[1]?.finish(2);
    expect(await results).toStrictEqual([
      { name: 'Lint', passed: true, code: 0, output: 'tudo certo\n', error: null },
      { name: 'Tipos', passed: false, code: 2, output: 'a.ts(3): erro\n', error: null },
    ]);
    expect(
      scripted.spawned.map((spawned) => [spawned.script, spawned.cwd, spawned.limit, spawned.env]),
    ).toStrictEqual([
      [join(scriptsDir, 'lint.sh'), '/copias/busca', 600, {}],
      [join(scriptsDir, 'tipos.sh'), '/copias/busca', 180, {}],
    ]);
  });

  test('[AGEVAL-BUS-U02] a script past its time, killed, missing or that does not start fails with the reason', async () => {
    const { w, scriptsDir, scripted, evals } = judge();
    const agent = dev([
      { name: 'Lento', script: 'evals/lint.sh', timeout: 1 },
      { name: 'Morto', script: 'evals/tipos.sh' },
      { name: 'Sumido', script: 'evals/sumido.sh' },
    ]);
    const results = evals.execute(
      agent,
      { cwd: '/copias/busca', project: w.project, base: null },
      'tarefa',
    );
    await settle();
    scripted.spawned[0]?.expire();
    await settle();
    scripted.spawned[1]?.finish(null);
    const [slow, killed, missing] = await results;
    expect(slow).toStrictEqual({
      name: 'Lento',
      passed: false,
      code: null,
      output: '',
      error: 'Passou de 1 min e foi parado.',
    });
    expect(killed).toStrictEqual({
      name: 'Morto',
      passed: false,
      code: null,
      output: '',
      error: 'Terminou por um sinal.',
    });
    expect(missing?.passed).toBe(false);
    expect(missing?.error?.startsWith('O script evals/sumido.sh não foi lido: ')).toBe(true);
    const line = join(scriptsDir, 'lint.sh');
    const refusing = new EvalsService(
      new DefinitionsRepository(new FsAdapter(scriptsDir), new FsAdapter('/')),
      new ScriptedMock({}, [line]),
      new CheckService(w.request, w.wait),
      new GroundService(new GuardService(new GitMock([]))),
    );
    expect(
      await refusing.execute(
        dev([{ name: 'Lint', script: 'evals/lint.sh' }]),
        { cwd: '/c', project: w.project, base: null },
        'tarefa',
      ),
    ).toStrictEqual([
      { name: 'Lint', passed: false, code: null, output: '', error: `Não deu para rodar: ${line}` },
    ]);
  });

  test('[AGEVAL-BUS-U03] the suites run together in the test queue, with the folder of the work, after the scripts', async () => {
    const { w, scripted, evals } = judge();
    const agent = dev([
      { name: 'Unitários', suite: 'unit' },
      { name: 'Lint', script: 'evals/lint.sh' },
      { name: 'Ponta a ponta', suite: 'e2e' },
    ]);
    const results = evals.execute(
      agent,
      { cwd: w.project, project: w.project, base: null },
      'tarefa',
    );
    await settle();
    scripted.spawned[0]?.finish(0);
    await settle();
    await settle();
    expect(scripts(w)).toStrictEqual(['pnpm install', 'pnpm test']);
    w.supervisor.spawned[1]?.finish(0);
    await settle();
    await settle();
    w.supervisor.spawned[2]?.expire();
    expect(
      (await results).map((result) => [result.name, result.passed, result.code, result.error]),
    ).toStrictEqual([
      ['Unitários', true, 0, null],
      ['Lint', true, 0, null],
      ['Ponta a ponta', false, null, 'Passou do limite da bateria e foi parada.'],
    ]);
    expect(w.queue.get('t-t1')?.requester).toBe('tarefa');
    expect(w.queue.get('t-t1')?.suites).toStrictEqual(['unit', 'e2e']);
  });

  test('[AGEVAL-BUS-U08] each eval of a round with suites says the run of the queue the round ran in, where its whole output is', async () => {
    const { w, scripted, evals } = judge();
    const agent = dev([
      { name: 'Unitários', suite: 'unit' },
      { name: 'Lint', script: 'evals/lint.sh' },
    ]);
    const results = evals.execute(
      agent,
      { cwd: w.project, project: w.project, base: null },
      'tarefa',
    );
    await settle();
    scripted.spawned[0]?.finish(0);
    await settle();
    await settle();
    w.supervisor.spawned[1]?.finish(0);
    expect((await results).map((result) => result.run)).toStrictEqual([
      { id: 't-t1', project: w.project },
      { id: 't-t1', project: w.project },
    ]);
  });

  test('[AGEVAL-BUS-U09] a round of scripts only is recorded as a finished run of the queue, with each script as a suite and its output in the log', async () => {
    const { w, scripted, evals } = judge([], true);
    const agent = dev([
      { name: 'Lint', script: 'evals/lint.sh' },
      { name: 'Tipos', script: 'evals/tipos.sh' },
    ]);
    const results = evals.execute(
      agent,
      { cwd: w.project, project: w.project, base: null },
      'tarefa',
    );
    await settle();
    scripted.spawned[0]?.say('tudo certo\n');
    scripted.spawned[0]?.finish(0);
    await settle();
    scripted.spawned[1]?.say('a.ts(3): erro');
    scripted.spawned[1]?.finish(2);
    const [lint, tipos] = await results;
    expect(lint?.run).toStrictEqual(tipos?.run);
    const id = lint?.run?.id ?? '';
    expect(w.queue.get(id)).toStrictEqual({
      id: 't-t1',
      project: w.project,
      source: w.project,
      branch: 'main',
      commit: 'foto-1',
      tree: 'arvore-1',
      base: null,
      status: 'failed',
      suites: ['Lint', 'Tipos'],
      requester: 'tarefa',
      agent: 'dev',
      slot: null,
      ahead: 0,
      created: AT,
      started: AT,
      finished: AT,
      results: [
        { suite: 'Lint', status: 'passed', code: 0, seconds: 0, tail: 'tudo certo\n' },
        { suite: 'Tipos', status: 'failed', code: 2, seconds: 0, tail: 'a.ts(3): erro' },
      ],
      error: null,
    });
    expect(w.queue.log(id)).toBe(
      '▸ Lint: evals/lint.sh\ntudo certo\n▸ Lint: código 0\n▸ Tipos: evals/tipos.sh\na.ts(3): erro\n▸ Tipos: código 2\n',
    );
  });

  test('[AGEVAL-BUS-U10] with suites, the scripts enter the run of the suites, before them, and every eval says that run', async () => {
    const { w, scripted, evals } = judge([], true);
    const agent = dev([
      { name: 'Unitários', suite: 'unit' },
      { name: 'Lint', script: 'evals/lint.sh' },
    ]);
    const results = evals.execute(
      agent,
      { cwd: w.project, project: w.project, base: null },
      'tarefa',
    );
    await settle();
    scripted.spawned[0]?.finish(0);
    await settle();
    await settle();
    w.supervisor.spawned[1]?.finish(0);
    expect((await results).map((result) => result.run)).toStrictEqual([
      { id: 't-t1', project: w.project },
      { id: 't-t1', project: w.project },
    ]);
    expect(w.queue.get('t-t1')?.suites).toStrictEqual(['Lint', 'unit']);
    expect(w.queue.get('t-t1')?.results.map((result) => result.suite)).toStrictEqual([
      'Lint',
      'unit',
    ]);
  });

  test('[AGEVAL-BUS-U04] a queue that refuses fails each suite with the reason; no evals, no results', async () => {
    const { w, evals } = judge();
    const agent = dev([
      { name: 'Unitários', suite: 'unit' },
      { name: 'E2E', suite: 'e2e' },
    ]);
    expect(
      await evals.execute(agent, { cwd: '/fora', project: w.project, base: null }, 'tarefa'),
    ).toStrictEqual([
      {
        name: 'Unitários',
        passed: false,
        code: null,
        output: '',
        error: '/fora não está num repositório git.',
      },
      {
        name: 'E2E',
        passed: false,
        code: null,
        output: '',
        error: '/fora não está num repositório git.',
      },
    ]);
    expect(
      await evals.execute(dev([]), { cwd: w.project, project: w.project, base: null }, 'tarefa'),
    ).toStrictEqual([]);
  });

  test('[AGEVAL-BUS-U05] with a base, each script gets it in VERBO_BASE', async () => {
    const { w, scriptsDir, scripted, evals } = judge();
    const agent = dev([{ name: 'Tipos', script: 'evals/tipos.sh' }]);
    const place = { cwd: '/copias/busca', project: w.project, base: 'features' };
    const results = evals.execute(agent, place, 'tarefa');
    await settle();
    scripted.spawned[0]?.finish(0);
    expect(await results).toStrictEqual([
      { name: 'Tipos', passed: true, code: 0, output: '', error: null },
    ]);
    expect(scripted.spawned.map((spawned) => [spawned.script, spawned.env])).toStrictEqual([
      [join(scriptsDir, 'tipos.sh'), { VERBO_BASE: 'features' }],
    ]);
  });

  test('[AGEVAL-BUS-U06] with the copy off the branch of the task, every eval fails with why, without running', async () => {
    const { w, scriptsDir, scripted } = judge();
    const detached = new GitMock([w.project], 'Ana Souza', { all: ['main'], current: null });
    const evals = new EvalsService(
      new DefinitionsRepository(new FsAdapter(scriptsDir), new FsAdapter('/')),
      scripted,
      new CheckService(w.request, w.wait),
      new GroundService(new GuardService(detached)),
    );
    const agent = dev([{ name: 'Tipos', script: 'evals/tipos.sh' }]);
    const place = { cwd: w.project, project: w.project, base: null, branch: 'verbo/busca' };
    const results = await evals.execute(agent, place, 'tarefa');
    expect(results.map((result) => [result.name, result.passed])).toStrictEqual([['Tipos', false]]);
    expect(String(results[0]?.error).includes('git checkout verbo/busca')).toBe(true);
    expect(scripted.spawned).toStrictEqual([]);
  });

  test('[AGEVAL-BUS-U07] on a branch the person approved items on, each script gets them in VERBO_APPROVALS', async () => {
    const { w, scriptsDir, scripted } = judge();
    const git = new GitMock([w.project], 'Ana Souza', {
      all: ['verbo/busca'],
      current: 'verbo/busca',
    });
    const approvals = new GrantsRepository(new FsAdapter(folder()));
    approvals.add(w.project, 'verbo/busca', {
      by: 'ana-souza',
      at: '2026-12-03T10:00:00.000Z',
      chat: 'polaris-1',
      items: ['a.spec.ts [testes-preservacao] spec apagado'],
    });
    const expose = new ExposeService(git, approvals);
    const evals = new EvalsService(
      new DefinitionsRepository(new FsAdapter(scriptsDir), new FsAdapter('/')),
      scripted,
      new CheckService(w.request, w.wait),
      new GroundService(new GuardService(git), expose),
    );
    const agent = dev([{ name: 'Tipos', script: 'evals/tipos.sh' }]);
    const place = { cwd: w.project, project: w.project, base: 'features', branch: 'verbo/busca' };
    const results = evals.execute(agent, place, 'tarefa');
    await settle();
    scripted.spawned[0]?.finish(0);
    await results;
    expect(scripted.spawned[0]?.env).toStrictEqual({
      VERBO_BASE: 'features',
      ...(await expose.execute(w.project, 'verbo/busca')),
    });
  });
});
