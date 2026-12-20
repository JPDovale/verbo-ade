import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { FollowService } from '../services/follow.service';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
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

/** A mesma receita, com a `unit` aceitando caminhos (com `paths`) e a `e2e`, não. */
const SCOPED = RECIPE.replace(
  '      run: pnpm test\n',
  '      run: pnpm test\n      paths: pnpm vitest run $VERBO_PATHS\n',
);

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
  machine: number | null = null,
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
  const shelf = folder();
  const queue = new QueueRepository(new FsAdapter(shelf));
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
  queue.readMachine(() => machine);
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
  const follow = new FollowService(wait, cancel, queue);
  const tools = new TestToolsService(request, follow, board, git);
  return {
    project,
    copies,
    git,
    supervisor,
    docker,
    records,
    runs,
    queue,
    shelf,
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

/** A linha do relatório que diz onde está o log completo da primeira execução. */
function logLine(w: World): string {
  return `Log completo: ${w.shelf}/tests/t-t1/output.log (abaixo vai só o fim de cada bateria que falhou).`;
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

/** Termina o comando rodado de número `at` com o código dado, e deixa a fila andar. */
async function end(w: World, at: number, code: number | null): Promise<void> {
  w.supervisor.spawned[at]?.finish(code);
  await settle();
}

/** O runtime de um chat do Claude Code. */
const CLAUDE = {
  provider: 'claude-code' as const,
  model: 'claude-opus-5-5',
  effort: 'high' as const,
  permissionMode: 'acceptEdits' as const,
  allowedTools: [],
  disallowedTools: [],
};

/** Um chat que trabalha na pasta dada (sem ela, um chat livre). */
function chatIn(project?: string): Chat {
  return { id: 'revisao', title: 'Revisão', runtime: CLAUDE, createdAt: AT, project };
}

describe('TestToolsService', () => {
  test('[TESTTO-BUS-U01] a chat in a project with tests gets run_tests, test_run and cancel_tests, describing the slots and suites', async () => {
    const w = world();
    const tools = await w.tools.execute(chatIn(join(w.project, 'apps')));
    expect(
      tools.map((tool) => [tool.name, tool.description, Object.keys(tool.input.shape)]),
    ).toStrictEqual([
      [
        'run_tests',
        'Põe na fila de testes do projeto o código desta pasta (ou de outra worktree do projeto, em path) como está agora, inclusive o que ainda não foi commitado, e espera o resultado. Cada execução roda numa cópia isolada, com portas e containers só dela: nada que outro agente rode atrapalha, e nada aqui o atrapalha. Até 2 execução(ões) roda(m) ao mesmo tempo; as outras esperam a vez na fila, e a espera conta. Baterias: unit (Unitários), e2e. Nenhuma bateria deste projeto aceita caminhos: um pedido com paths é recusado. Uma bateria que já passou com este mesmo código (o mesmo conteúdo, commitado ou não), a mesma base e a mesma receita não roda de novo: o resultado vem do cache, marcado como reaproveitado (com fresh: true, roda tudo). O cache separa as execuções limitadas a caminhos das completas: uma só reaproveita outra do mesmo tipo, e com os mesmos caminhos. Devolve o resultado de cada bateria (com o fim da saída das que falharam) e o caminho do log completo. Com wait: false, só põe na fila e devolve o id, para acompanhar com test_run ou desistir com cancel_tests.',
        ['path', 'suites', 'wait', 'fresh', 'paths'],
      ],
      [
        'test_run',
        'Como está uma execução de testes (pelo id que a run_tests devolveu): na fila (e quantas na frente), rodando, ou o resultado, com o caminho do log completo. Com wait: true, espera ela terminar e devolve o resultado.',
        ['id', 'wait'],
      ],
      [
        'cancel_tests',
        'Cancela uma execução de testes que esta conversa pediu (pelo id): na fila, ela sai na hora; rodando, a bateria da vez é parada e as que faltam ficam puladas. Use quando o resultado não interessa mais (o código já mudou, ou a bateria errada foi pedida), para liberar a fila.',
        ['id'],
      ],
    ]);
  });

  test('[TESTTO-BUS-U02] no tools without a project, outside a repository or without tests', async () => {
    const w = world();
    const untested = world(UNTESTED);
    expect(await w.tools.execute(chatIn())).toStrictEqual([]);
    expect(await w.tools.execute(chatIn(folder()))).toStrictEqual([]);
    expect(await untested.tools.execute(chatIn(untested.project))).toStrictEqual([]);
  });

  test('[TESTTO-BUS-U03] run_tests waits and reports each suite, with the end of the output of the ones that failed', async () => {
    const w = world();
    const [run] = await w.tools.execute(chatIn(w.project));
    const report = run?.start({});
    await settle();
    w.supervisor.spawned[1]?.say('12 passed\n');
    await end(w, 1, 0);
    w.supervisor.spawned[2]?.say('boom\n');
    await end(w, 2, 2);
    expect(await report).toBe(
      `Execução t-t1: failed\nCódigo: main (foto foto-1), em ${w.project}\n${logLine(w)}\nVaga: 1\nBaterias:\n- unit: passed (0s, código 0)\n- e2e: failed (0s, código 2)\n\`\`\`\nboom\n\`\`\``,
    );
    expect(w.queue.get('t-t1')?.requester).toBe('revisao');
  });

  test('[TESTTO-BUS-U04] with wait false, run_tests only queues and says where the run is', async () => {
    const w = world(RECIPE.replace('  parallel: 2\n', ''));
    const [run] = await w.tools.execute(chatIn(w.project));
    expect(await run?.start({ suites: ['unit'], wait: false })).toBe(
      `Execução t-t1: running\nCódigo: main (foto foto-1), em ${w.project}\nVaga: 1\nAinda vão rodar: unit`,
    );
    expect(await run?.start({ wait: false })).toBe(
      `Execução t-t3: queued\nCódigo: main (foto foto-2), em ${w.project}\nNa fila: 0 na frente.\nAinda vão rodar: unit, e2e`,
    );
  });

  test('[TESTTO-BUS-U05] a refused run_tests answers why', async () => {
    const w = world();
    const [run] = await w.tools.execute(chatIn(w.project));
    expect(await run?.start({ suites: ['lint'], wait: false })).toBe(
      'Baterias que o projeto não tem: lint. As que tem: unit, e2e.',
    );
  });

  test('[TESTTO-BUS-U06] run_tests with an input it does not understand runs every suite', async () => {
    const w = world();
    const [run] = await w.tools.execute(chatIn(w.project));
    const report = run?.start({ suites: 'unit' });
    await settle();
    await end(w, 1, 0);
    await end(w, 2, 0);
    expect(await report).toBe(
      `Execução t-t1: passed\nCódigo: main (foto foto-1), em ${w.project}\n${logLine(w)}\nVaga: 1\nBaterias:\n- unit: passed (0s, código 0)\n- e2e: passed (0s, código 0)`,
    );
  });

  test('[TESTTO-BUS-U07] a suite past its limit shows the end of its output', async () => {
    const w = world();
    const [run] = await w.tools.execute(chatIn(w.project));
    const report = run?.start({ suites: ['unit'] });
    await settle();
    w.supervisor.spawned[1]?.say('travou\n');
    w.supervisor.spawned[1]?.expire();
    await settle();
    expect(await report).toBe(
      `Execução t-t1: failed\nCódigo: main (foto foto-1), em ${w.project}\n${logLine(w)}\nVaga: 1\nBaterias:\n- unit: timeout (0s)\n\`\`\`\ntravou\n\`\`\``,
    );
  });

  test('[TESTTO-BUS-U08] test_run looks at a run, or waits for it with wait', async () => {
    const w = world();
    const [run, look] = await w.tools.execute(chatIn(w.project));
    await run?.start({ suites: ['unit'], wait: false });
    expect(await look?.start({ id: 't-t1' })).toBe(
      `Execução t-t1: running\nCódigo: main (foto foto-1), em ${w.project}\nVaga: 1\nAinda vão rodar: unit`,
    );
    const waited = look?.start({ id: 't-t1', wait: true });
    await settle();
    await end(w, 1, 0);
    expect(await waited).toBe(
      `Execução t-t1: passed\nCódigo: main (foto foto-1), em ${w.project}\n${logLine(w)}\nVaga: 1\nBaterias:\n- unit: passed (0s, código 0)`,
    );
  });

  test('[TESTTO-BUS-U09] test_run of a detached, failed or cancelled run says so, without what was left to run', async () => {
    const w = world();
    const [, look] = await w.tools.execute(chatIn(w.project));
    w.queue.add(
      testRun(w, { id: 't-x1', branch: null, status: 'error', slot: null, error: 'Sem vaga.' }),
    );
    w.queue.add(testRun(w, { id: 't-x2', status: 'cancelled' }));
    expect(await look?.start({ id: 't-x1' })).toBe(
      `Execução t-x1: error\nCódigo: HEAD solto (foto foto-1), em ${w.project}\nErro: Sem vaga.`,
    );
    expect(await look?.start({ id: 't-x2' })).toBe(
      `Execução t-x2: cancelled\nCódigo: main (foto foto-1), em ${w.project}\nVaga: 1`,
    );
  });

  test('[TESTTO-BUS-U10] test_run without the id, or of a run that does not exist, says so', async () => {
    const w = world();
    const [, look] = await w.tools.execute(chatIn(w.project));
    expect(await look?.start({})).toBe('Diga o id da execução.');
    expect(await look?.start({ id: 't-nada', wait: true })).toBe('A execução t-nada não existe.');
  });
  test('[TESTTO-BUS-U11] a task with a worktree tests the code of its copy, not the one of the root', async () => {
    const w = world(RECIPE.replace('  parallel: 2\n', ''));
    const copy = join(w.project, '.copias/busca');
    const task: Chat = {
      ...chatIn(w.project),
      worktree: { path: copy, branch: 'verbo/busca-t1', from: 'main' },
    };
    const [run] = await w.tools.execute(task);
    expect(await run?.start({ suites: ['unit'], wait: false })).toBe(
      `Execução t-t1: running\nCódigo: main (foto foto-1), em ${copy}\nVaga: 1\nAinda vão rodar: unit`,
    );
    expect(w.queue.get('t-t1')?.source).toBe(copy);
  });

  test('[TESTTO-BUS-U12] cancel_tests cancels the run the chat asked for, and the queued one leaves at once', async () => {
    const w = world(RECIPE.replace('  parallel: 2\n', ''));
    const [run, , cancel] = await w.tools.execute(chatIn(w.project));
    await run?.start({ suites: ['unit'], wait: false });
    await run?.start({ suites: ['unit'], wait: false });
    expect(await cancel?.start({ id: 't-t3' })).toBe(
      `Execução t-t3: cancelled\nCódigo: main (foto foto-2), em ${w.project}`,
    );
    expect(w.queue.get('t-t3')?.status).toBe('cancelled');
    expect(w.queue.get('t-t1')?.status).toBe('running');
  });

  test('[TESTTO-BUS-U13] cancel_tests refuses a run another one asked for, or that does not exist, and needs the id', async () => {
    const w = world();
    const [, , cancel] = await w.tools.execute(chatIn(w.project));
    w.queue.add(testRun(w, { id: 't-x1', status: 'queued' }));
    expect(await cancel?.start({ id: 't-x1' })).toBe(
      'A execução t-x1 não foi pedida por esta conversa: só quem pediu pode cancelar.',
    );
    expect(w.queue.get('t-x1')?.status).toBe('queued');
    expect(await cancel?.start({ id: 't-nada' })).toBe('A execução t-nada não existe.');
    expect(await cancel?.start({})).toBe('Diga o id da execução.');
  });

  test('[TESTTO-BUS-U14] the run of the chat of an agent keeps which agent asked', async () => {
    const w = world();
    const chat: Chat = { ...chatIn(w.project), subject: { kind: 'agent', slug: 'rigel' } };
    const [run] = await w.tools.execute(chat);
    await run?.start({ suites: ['unit'], wait: false });
    expect(w.queue.get('t-t1')?.agent).toBe('rigel');
  });

  test('[TESTTO-BUS-U15] run_tests of the same code again reuses the suites that passed, says so, and fresh runs them again', async () => {
    const w = world();
    w.git.contents.set(w.project, 'arvore-loja');
    const [run] = await w.tools.execute(chatIn(w.project));
    const first = run?.start({});
    await settle();
    await end(w, 1, 0);
    await end(w, 2, 0);
    await first;
    expect(w.queue.get('t-t1')?.status).toBe('passed');
    expect(await run?.start({})).toBe(
      `Execução t-t3: passed\nCódigo: main (foto foto-2), em ${w.project}\n2 bateria(s) não rodaram: já tinham passado com este mesmo código, base e receita (o resultado veio do cache; fresh: true roda de novo).\nBaterias:\n- unit: passed (0s, código 0, reaproveitada da execução t-t1)\n- e2e: passed (0s, código 0, reaproveitada da execução t-t1)`,
    );
    expect(w.supervisor.spawned).toHaveLength(3);
    expect(await run?.start({ fresh: true, wait: false })).toBe(
      `Execução t-t4: running\nCódigo: main (foto foto-3), em ${w.project}\nVaga: 1\nAinda vão rodar: unit, e2e`,
    );
    expect(w.queue.get('t-t4')?.fresh).toBe(true);
  });

  test('[TESTTO-BUS-U16] a run waiting only for the limit of tests of the machine says so, with the limit', async () => {
    const w = world(RECIPE, { 'pnpm install': 0 }, [], 1);
    const [run] = await w.tools.execute(chatIn(w.project));
    await run?.start({ wait: false });
    expect(await run?.start({ wait: false })).toBe(
      `Execução t-t3: queued\nCódigo: main (foto foto-2), em ${w.project}\nNa fila: 0 na frente. O projeto tem vaga; espera o limite de testes da máquina (1 ao mesmo tempo, em todos os projetos).\nAinda vão rodar: unit, e2e`,
    );
  });

  test('[TESTTO-BUS-U17] with a limit of the machine, a run waiting for its project says only its place in line', async () => {
    const w = world(RECIPE.replace('  parallel: 2\n', ''), { 'pnpm install': 0 }, [], 3);
    const [run] = await w.tools.execute(chatIn(w.project));
    await run?.start({ wait: false });
    expect(await run?.start({ wait: false })).toBe(
      `Execução t-t3: queued\nCódigo: main (foto foto-2), em ${w.project}\nNa fila: 0 na frente.\nAinda vão rodar: unit, e2e`,
    );
  });

  test('[TESTTO-BUS-U18] the description marks the suites that accept paths and says how to ask with them', async () => {
    const w = world(SCOPED);
    const [run] = await w.tools.execute(chatIn(w.project));
    expect(run?.description).toBe(
      'Põe na fila de testes do projeto o código desta pasta (ou de outra worktree do projeto, em path) como está agora, inclusive o que ainda não foi commitado, e espera o resultado. Cada execução roda numa cópia isolada, com portas e containers só dela: nada que outro agente rode atrapalha, e nada aqui o atrapalha. Até 2 execução(ões) roda(m) ao mesmo tempo; as outras esperam a vez na fila, e a espera conta. Baterias: unit (Unitários) [aceita caminhos], e2e. Com paths (arquivos, pastas ou globs com *, ? e **, relativos à raiz da cópia testada; chaves como {a,b} não são expandidas: passe um caminho por alternativa), só rodam as baterias que aceitam caminhos (as marcadas com [aceita caminhos]), e só sobre eles: sem suites, rodam todas essas (o relatório lista as que não rodaram), e pedir em suites uma que não aceita é recusado. Passe specs ou pastas de specs: um caminho que não casa com nada faz a bateria falhar. Uma bateria que já passou com este mesmo código (o mesmo conteúdo, commitado ou não), a mesma base e a mesma receita não roda de novo: o resultado vem do cache, marcado como reaproveitado (com fresh: true, roda tudo). O cache separa as execuções limitadas a caminhos das completas: uma só reaproveita outra do mesmo tipo, e com os mesmos caminhos. Devolve o resultado de cada bateria (com o fim da saída das que falharam) e o caminho do log completo. Com wait: false, só põe na fila e devolve o id, para acompanhar com test_run ou desistir com cancel_tests.',
    );
  });

  test('[TESTTO-BUS-U19] run_tests with paths runs only the suites that accept them, over them, and the report says the paths and the suites left out', async () => {
    const w = world(SCOPED);
    const [run, look] = await w.tools.execute(chatIn(w.project));
    const report = run?.start({ paths: ['src/b.spec.ts', './src/a/'] });
    await settle();
    await end(w, 1, 0);
    const expected = `Execução t-t1: passed\nCódigo: main (foto foto-1), em ${w.project}\nCaminhos: src/a, src/b.spec.ts\n${logLine(w)}\nVaga: 1\nNão rodaram (não aceitam caminhos; sem paths na receita): e2e\nBaterias:\n- unit: passed (0s, código 0)`;
    expect(await report).toBe(expected);
    expect(await look?.start({ id: 't-t1' })).toBe(expected);
    expect(w.queue.get('t-t1')?.paths).toStrictEqual(['src/a', 'src/b.spec.ts']);
    expect(
      w.supervisor.spawned.slice(1).map((spawned) => [spawned.script, spawned.env['VERBO_PATHS']]),
    ).toStrictEqual([['pnpm vitest run $VERBO_PATHS', 'src/a\nsrc/b.spec.ts']]);
  });

  test('[TESTTO-BUS-U20] run_tests with paths a suite does not accept, or with an invalid path, answers why', async () => {
    const w = world(SCOPED);
    const [run] = await w.tools.execute(chatIn(w.project));
    expect(await run?.start({ suites: ['e2e'], paths: ['src/a'], wait: false })).toBe(
      'Baterias que não aceitam caminhos (sem `paths` na receita): e2e. As que aceitam: unit.',
    );
    expect(await run?.start({ paths: ['/src/a'], wait: false })).toBe(
      'Caminho recusado: "/src/a" é absoluto; diga-o a partir da raiz da cópia testada. Os caminhos são relativos à raiz da cópia testada.',
    );
    expect(w.queue.all()).toStrictEqual([]);
  });

  test('[TESTTO-BUS-U21] a run limited to paths with suites skipped because the recipe changed says so; a cancelled one does not', async () => {
    const w = world(SCOPED);
    const [, look] = await w.tools.execute(chatIn(w.project));
    const skipped = { suite: 'unit', status: 'skipped', code: null, seconds: 0, tail: '' } as const;
    w.queue.add(
      testRun(w, {
        id: 't-x1',
        status: 'failed',
        suites: ['unit'],
        paths: ['src/a'],
        results: [skipped],
      }),
    );
    w.queue.add(
      testRun(w, {
        id: 't-x2',
        status: 'cancelled',
        suites: ['unit'],
        paths: ['src/a'],
        results: [skipped],
      }),
    );
    expect(await look?.start({ id: 't-x1' })).toBe(
      `Execução t-x1: failed\nCódigo: main (foto foto-1), em ${w.project}\nCaminhos: src/a\nVaga: 1\nPuladas (a receita mudou: a bateria saiu ou não aceita mais caminhos): unit\nBaterias:\n- unit: skipped (0s)`,
    );
    expect(await look?.start({ id: 't-x2' })).toBe(
      `Execução t-x2: cancelled\nCódigo: main (foto foto-1), em ${w.project}\nCaminhos: src/a\nVaga: 1\nBaterias:\n- unit: skipped (0s)`,
    );
  });

  test('[TESTTO-BUS-U22] run_tests of the same paths in another order reuses the limited run, never the full one', async () => {
    const w = world(SCOPED);
    w.git.contents.set(w.project, 'arvore-loja');
    const [run] = await w.tools.execute(chatIn(w.project));
    const first = run?.start({ suites: ['unit'], paths: ['src/b', 'src/a'] });
    await settle();
    await end(w, 1, 0);
    await first;
    expect(await run?.start({ paths: ['src/a', 'src/b'] })).toBe(
      `Execução t-t3: passed\nCódigo: main (foto foto-2), em ${w.project}\nCaminhos: src/a, src/b\n1 bateria(s) não rodaram: já tinham passado com este mesmo código, base e receita (o resultado veio do cache; fresh: true roda de novo).\nNão rodaram (não aceitam caminhos; sem paths na receita): e2e\nBaterias:\n- unit: passed (0s, código 0, reaproveitada da execução t-t1)`,
    );
    expect(await run?.start({ suites: ['unit'], wait: false })).toBe(
      `Execução t-t4: running\nCódigo: main (foto foto-3), em ${w.project}\nVaga: 1\nAinda vão rodar: unit`,
    );
  });
});
