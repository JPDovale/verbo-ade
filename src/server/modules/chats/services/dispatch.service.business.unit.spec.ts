import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import type { Chat, Launch } from '../../../../shared/schemas/chat.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { GuardService } from '../../sandboxes/services/guard.service';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { DispatchService } from './dispatch.service';
import { RoundsService } from './rounds.service';

import { BatteryService } from '../../tests/services/battery.service';
import { CheckService } from '../../tests/services/check.service';
import { CopyService } from '../../sandboxes/services/copy.service';
import { EnqueueService } from '../../tests/services/enqueue.service';
import { ScopeService } from '../../tests/services/scope.service';
import { ExecuteService } from '../../tests/services/execute.service';
import { FinishService } from '../../tests/services/finish.service';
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
import { ScriptedMock as SupervisorMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { LineageService } from '../../tests/services/lineage.service';

import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { EvalsService } from '../../tests/services/evals.service';
import { GroundService } from '../../tests/services/ground.service';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';
import { RecallService } from '../../tests/services/recall.service';
import { RememberService } from '../../tests/services/remember.service';
import { StepService } from '../../tests/services/step.service';
import { AdmitService } from '../../tests/services/admit.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-dispatch-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const TASK: Chat = {
  id: 'tarefa',
  title: '',
  runtime: {
    provider: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'high',
    permissionMode: 'auto',
    allowedTools: [],
    disallowedTools: [],
  },
  createdAt: '2026-11-28T12:00:00.000Z',
  worktree: { path: '/copias/busca', branch: 'verbo/busca', from: 'main' },
};
const { worktree: _copy, ...person } = TASK;
const PERSON: Chat = { ...person, id: 'pessoa' };

/** O despacho com o git da cópia na branch dada e um `launch` que anota cada mensagem. */
function world(current: string | null) {
  const definitions = new DefinitionsRepository(new FsAdapter(root()), new FsAdapter('/'));
  const git = new GitMock(['/copias/busca'], 'Ana Souza', { all: ['main'], current });
  const guard = new GuardService(git);
  const dispatch = new DispatchService(
    guard,
    new RoundsService(
      definitions,
      new EvalsService(
        definitions,
        new SupervisorMock(),
        checks(git, root()),
        new GroundService(guard),
      ),
      new TranscriptsRepository(new FsAdapter(root())),
      new FixedMock(),
    ),
  );
  const launched: (readonly [string, string])[] = [];
  const launch: Launch = (id, text) => {
    launched.push([id, text]);
    return Promise.resolve(ok(Promise.resolve(ok({ ok: true, text: 'Feito.' }))));
  };
  return { dispatch, launch, launched };
}

describe('DispatchService', () => {
  test('[DISPAT-BUS-U01] on the branch of the task, the turn starts and its reply comes back', async () => {
    const { dispatch, launch, launched } = world('verbo/busca');
    const sent = await dispatch.execute(TASK, 'Siga.', launch, PERSON);
    expect(launched).toStrictEqual([['tarefa', 'Siga.']]);
    expect(sent.ok && (await sent.value.finished)).toStrictEqual(ok({ ok: true, text: 'Feito.' }));
  });

  test('[DISPAT-BUS-U02] off the branch of the task, nothing starts', async () => {
    const { dispatch, launch, launched } = world(null);
    const sent = await dispatch.execute(TASK, 'Siga.', launch, PERSON);
    expect(!sent.ok && sent.error.code).toBe('off-branch');
    expect(launched).toStrictEqual([]);
  });

  test('[DISPAT-BUS-U03] a turn that does not start comes back with why, and a chat without a copy is not checked', async () => {
    const { dispatch } = world(null);
    const busy = { code: 'busy', message: 'Ocupado.' };
    const { worktree: _worktree, ...plain } = TASK;
    expect(
      await dispatch.execute(
        plain,
        'Siga.',
        () => Promise.resolve({ ok: false, error: busy }),
        PERSON,
      ),
    ).toStrictEqual({
      ok: false,
      error: busy,
    });
  });
});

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
