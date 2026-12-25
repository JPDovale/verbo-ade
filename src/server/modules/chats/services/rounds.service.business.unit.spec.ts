import { mkdtempSync, rmSync } from 'node:fs';
import { GuardService } from '../../sandboxes/services/guard.service';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { BatteryService } from '../../tests/services/battery.service';
import { CheckService } from '../../tests/services/check.service';
import { CopyService } from '../../sandboxes/services/copy.service';
import { EnqueueService } from '../../tests/services/enqueue.service';
import { ScopeService } from '../../tests/services/scope.service';
import { ExecuteService } from '../../tests/services/execute.service';
import { FinishService } from '../../tests/services/finish.service';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { IsolateService } from '../../sandboxes/services/isolate.service';
import { LeaseService } from '../../sandboxes/services/lease.service';
import { PlanService } from '../../sandboxes/services/plan.service';
import { PrepareService } from '../../sandboxes/services/prepare.service';
import { PrimeService } from '../../tests/services/prime.service';
import { ProvisionService } from '../../tests/services/provision.service';
import { PumpService } from '../../tests/services/pump.service';
import { QueueRepository } from '../../tests/repositories/queue.repository';
import { RecipesRepository } from '../../sandboxes/repositories/recipes.repository';
import { RecordedMock as RecordedDocker } from '../../../shared/providers/containers/mocks/recorded.mock';
import { RecordsRepository } from '../../sandboxes/repositories/records.repository';
import { RequestService } from '../../tests/services/request.service';
import { RunService } from '../../sandboxes/services/run.service';
import { RunsRepository } from '../../sandboxes/repositories/runs.repository';
import { SlotService } from '../../tests/services/slot.service';
import { StageService } from '../../sandboxes/services/stage.service';
import { SuiteService } from '../../tests/services/suite.service';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { WaitService } from '../../tests/services/wait.service';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as SupervisorMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { EvalsService } from '../../tests/services/evals.service';
import { GroundService } from '../../tests/services/ground.service';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { Launch, Reply } from '../../../../shared/schemas/chat.schema';
import { RoundsService } from './rounds.service';

import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { LineageService } from '../../tests/services/lineage.service';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';
import { RecallService } from '../../tests/services/recall.service';
import { RememberService } from '../../tests/services/remember.service';
import { StepService } from '../../tests/services/step.service';
import { AdmitService } from '../../tests/services/admit.service';
const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-rounds-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** O git de uma cópia de trabalho na branch dada (a da tarefa, ou outra). */
function onBranch(path: string, current: string | null): GitMock {
  return new GitMock([path], 'Ana Souza', { all: ['main'], current });
}

/** Deixa rodar tudo o que já está na fila das promessas (sem esperar tempo nenhum). */
function settle(): Promise<void> {
  return new Promise<void>((done) => {
    setImmediate(() => {
      done();
    });
  });
}

const AT = '2026-11-28T09:00:00.000Z';

const CLAUDE = {
  provider: 'claude-code' as const,
  model: 'claude-opus-5-5',
  effort: 'high' as const,
  permissionMode: 'acceptEdits' as const,
  allowedTools: [],
  disallowedTools: [],
};

/** O agente dev, com o eval Lint (o script evals/lint.sh) e duas rodadas. */
const DEV: Agent = {
  slug: 'dev',
  name: 'Dev',
  description: '',
  runtime: CLAUDE,
  systemPrompt: '',
  evals: [{ name: 'Lint', script: 'evals/lint.sh' }],
  attempts: 2,
};

/** Um turno que terminou bem, com o texto dado. */
function replied(text: string): Promise<Result<Reply, AppError>> {
  return Promise.resolve(ok({ ok: true, text }));
}

/**
 * Um projeto com o agente dev (ou o dado) e a tarefa dele, `tarefa`, numa cópia de trabalho; o
 * supervisor de mentira e um `launch` que anota cada mensagem e responde "Corrigi.".
 */
function world(agent: Agent = DEV, task: Partial<Chat> = {}, head: string | null = 'verbo/busca') {
  const project = root();
  const definitions = new DefinitionsRepository(new FsAdapter(root()), new FsAdapter('/'));
  definitions.write(agent, project);
  definitions.writeScripts('dev', { 'lint.sh': 'pnpm lint\n' }, project);
  const transcripts = new TranscriptsRepository(new FsAdapter(root()));
  transcripts.save({
    id: 'tarefa',
    title: '',
    runtime: CLAUDE,
    createdAt: AT,
    subject: { kind: 'agent', slug: 'dev' },
    parent: 'livre',
    project,
    worktree: { path: '/copias/busca', branch: 'verbo/busca', from: 'main' },
    ...task,
  });
  const supervisor = new SupervisorMock();
  const rounds = new RoundsService(
    definitions,
    new EvalsService(
      definitions,
      supervisor,
      checks(new GitMock([]), root()),
      new GroundService(new GuardService(onBranch('/copias/busca', head))),
    ),
    transcripts,
    new FixedMock(AT),
  );
  const launched: (readonly [string, string])[] = [];
  const launch: Launch = (id, text) => {
    launched.push([id, text]);
    return Promise.resolve(ok(replied('Corrigi.')));
  };
  return { project, transcripts, supervisor, rounds, launch, launched };
}

/** A fila de testes de um projeto que não existe: os evals que pedem baterias recebem o erro dela. */
function checks(git: GitMock, copies: string): CheckService {
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(copies));
  const recipes = new RecipesRepository(disk);
  const compose = new YamlAdapter();
  const docker = new RecordedDocker();
  const ports = new TableMock();
  const supervisor = new SupervisorMock();
  const clock = new FixedMock();
  const runs = new RunsRepository();
  const queue = new QueueRepository(new FsAdapter(root()));
  const prepare = new PrepareService(
    records,
    new PlanService(recipes, disk, compose),
    new LeaseService(records, ports, new RecordedDocker(), new MemoryLog()),
    runs,
  );
  const provision = new ProvisionService(
    prepare,
    new StageService(new CopyService(disk, runs), new IsolateService(disk, compose, docker)),
    new PrimeService(git, records, new RunService(runs, supervisor, ports)),
    recipes,
  );
  const execute = new ExecuteService(
    new SlotService(git, new FsAdapter(copies), records, clock),
    provision,
    new BatteryService(
      new StepService(
        new SuiteService(runs, supervisor, clock),
        queue,
        new RecallService(queue),
        new RememberService(queue),
      ),
      queue,
      docker,
    ),
    new FinishService(queue, git, clock, runs),
  );
  const request = new RequestService(
    new EnqueueService(
      git,
      new ScopeService(recipes),
      new AdmitService(git, queue, new RecallService(queue)),
      clock,
    ),
    new PumpService(queue, recipes, execute, clock),
    queue,
    new LineageService(records, new ManifestsRepository(new FsAdapter('/')), git),
  );
  return new CheckService(request, new WaitService(queue));
}

describe('RoundsService', () => {
  test('[ROUNDS-BUS-U01] after a turn that ends well, the evals run in the copy of the task and the reply says they passed', async () => {
    const { project, transcripts, supervisor, rounds, launch, launched } = world();
    const done = rounds.execute('tarefa', replied('Feito.'), launch);
    await settle();
    supervisor.spawned[0]?.say('limpo\n');
    supervisor.spawned[0]?.finish(0);
    expect(await done).toStrictEqual({
      ok: true,
      value: { ok: true, text: 'Feito.\n\nOs evals passaram.' },
    });
    expect(supervisor.spawned.map((spawned) => [spawned.script, spawned.cwd])).toStrictEqual([
      [join(project, '.verbo/agents/dev/evals/lint.sh'), '/copias/busca'],
    ]);
    const chat = transcripts.read('tarefa');
    expect(chat.ok && transcripts.events(chat.value)).toStrictEqual({
      ok: true,
      value: [
        {
          type: 'evals',
          at: AT,
          round: 1,
          of: 2,
          results: [{ name: 'Lint', passed: true, code: 0, output: 'limpo\n', error: null }],
        },
      ],
    });
    expect(launched).toStrictEqual([]);
  });

  test('[ROUNDS-BUS-U02] evals that fail send the agent back with the output, and passing on the next round says which', async () => {
    const { supervisor, rounds, launch, launched } = world();
    const done = rounds.execute('tarefa', replied('Feito.'), launch);
    await settle();
    supervisor.spawned[0]?.say('a.ts: erro\n');
    supervisor.spawned[0]?.finish(1);
    await settle();
    await settle();
    supervisor.spawned[1]?.finish(0);
    expect(await done).toStrictEqual({
      ok: true,
      value: { ok: true, text: 'Corrigi.\n\nOs evals passaram na rodada 2 de 2.' },
    });
    expect(launched).toStrictEqual([
      [
        'tarefa',
        'Os evals falharam (rodada 1 de 2). Corrija o que for preciso e termine de novo: eles rodam outra vez quando você terminar.\n\nLint: saiu com o código 1:\n\n```\na.ts: erro\n```',
      ],
    ]);
  });

  test('[ROUNDS-BUS-U03] when the rounds end with evals failing, the reply is unsuccessful and says what failed', async () => {
    const two: Agent = {
      ...DEV,
      evals: [...(DEV.evals ?? []), { name: 'Tipos', script: 'evals/lint.sh' }],
      attempts: 1,
    };
    const { supervisor, rounds, launch, launched } = world(two);
    const done = rounds.execute('tarefa', replied('Feito.'), launch);
    await settle();
    supervisor.spawned[0]?.finish(0);
    await settle();
    supervisor.spawned[1]?.expire();
    expect(await done).toStrictEqual({
      ok: true,
      value: {
        ok: false,
        text: 'Feito.\n\nOs evals falharam.\n\nTipos: Passou de 10 min e foi parado.\n\nPassaram: Lint.',
      },
    });
    expect(launched).toStrictEqual([]);
  });

  test('[ROUNDS-BUS-U04] a failed turn, an agent without evals or a chat outside a project come back as they are', async () => {
    const plain = world({ ...DEV, evals: [] });
    const outside = world(DEV, { project: undefined, worktree: undefined });
    const failed: Result<Reply, AppError> = ok({ ok: false, text: 'Sem cota.' });
    expect(await plain.rounds.execute('tarefa', replied('Feito.'), plain.launch)).toStrictEqual({
      ok: true,
      value: { ok: true, text: 'Feito.' },
    });
    expect(await outside.rounds.execute('tarefa', replied('Feito.'), outside.launch)).toStrictEqual(
      {
        ok: true,
        value: { ok: true, text: 'Feito.' },
      },
    );
    expect(
      await plain.rounds.execute('tarefa', Promise.resolve(failed), plain.launch),
    ).toStrictEqual(failed);
    expect(await plain.rounds.execute('sumida', replied('Oi.'), plain.launch)).toStrictEqual({
      ok: true,
      value: { ok: true, text: 'Oi.' },
    });
    expect([plain.supervisor.spawned.length, outside.supervisor.spawned.length]).toStrictEqual([
      0, 0,
    ]);
  });

  test('[ROUNDS-BUS-U05] a retry the chat refuses, or a retried turn that fails, ends the rounds with it', async () => {
    const busy = { code: 'busy', message: 'Este chat já está respondendo.' };
    const refusing = world();
    const done = refusing.rounds.execute('tarefa', replied('Feito.'), () =>
      Promise.resolve(fail(busy)),
    );
    await settle();
    refusing.supervisor.spawned[0]?.finish(1);
    expect(await done).toStrictEqual({ ok: false, error: busy });
    const broken = world();
    const lost = broken.rounds.execute('tarefa', replied('Feito.'), () =>
      Promise.resolve(ok(Promise.resolve(ok({ ok: false, text: 'Caiu.' })))),
    );
    await settle();
    broken.supervisor.spawned[0]?.finish(1);
    expect(await lost).toStrictEqual({ ok: true, value: { ok: false, text: 'Caiu.' } });
  });

  test('[ROUNDS-BUS-U06] the evals get the branch the copy came from, without origin/, in VERBO_BASE', async () => {
    const { supervisor, rounds, launch } = world(DEV, {
      worktree: { path: '/copias/busca', branch: 'verbo/busca', from: 'origin/features' },
    });
    const done = rounds.execute('tarefa', replied('Feito.'), launch);
    await settle();
    supervisor.spawned[0]?.finish(0);
    expect(await done).toStrictEqual({
      ok: true,
      value: { ok: true, text: 'Feito.\n\nOs evals passaram.' },
    });
    expect(supervisor.spawned.map((spawned) => spawned.env)).toStrictEqual([
      { VERBO_BASE: 'features' },
    ]);
  });

  test('[ROUNDS-BUS-U07] with the copy off the branch of the task, no eval runs and the agent is sent back to fix it', async () => {
    const { supervisor, rounds, launch, launched } = world(DEV, {}, null);
    const reply = await rounds.execute('tarefa', replied('Feito.'), launch);
    expect(supervisor.spawned.length).toBe(0);
    expect(reply.ok && reply.value.ok).toBe(false);
    expect(String(launched[0]?.[1]).includes('está com o HEAD solto')).toBe(true);
  });
});
