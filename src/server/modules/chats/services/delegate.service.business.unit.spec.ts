import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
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
import { RequestService } from '../../tests/services/request.service';
import { RunService } from '../../sandboxes/services/run.service';
import { RunsRepository } from '../../sandboxes/repositories/runs.repository';
import { SlotService } from '../../tests/services/slot.service';
import { StageService } from '../../sandboxes/services/stage.service';
import { SuiteService } from '../../tests/services/suite.service';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { WaitService } from '../../tests/services/wait.service';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RoundsService } from './rounds.service';
import { EvalsService } from '../../tests/services/evals.service';
import { GroundService } from '../../tests/services/ground.service';
import { ScriptedMock as SupervisorMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { ReachService } from './reach.service';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Calls, Chat } from '../../../../shared/schemas/chat.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { PlansRepository } from '../../rooms/repositories/plans.repository';
import { LinksRepository } from '../repositories/links.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { CreateService } from './create.service';
import type { Launch } from '../../../../shared/schemas/chat.schema';
import { DelegateService } from './delegate.service';
import { LineupService } from './lineup.service';
import { SeatService } from './seat.service';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { PeopleRepository } from '../../projects/repositories/people.repository';
import { CastService } from '../../projects/services/cast.service';
import { MineService } from '../../projects/services/mine.service';
import { PersonService } from '../../projects/services/person.service';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { RecordsRepository } from '../../sandboxes/repositories/records.repository';
import { AssignService } from '../../sandboxes/services/assign.service';
import { OwnService } from '../../sandboxes/services/own.service';
import { WorkplaceService } from '../../sandboxes/services/workplace.service';
import { CheckoutService } from '../../sandboxes/services/checkout.service';
import { BranchesService } from '../../projects/services/branches.service';
import { HandoffService } from './handoff.service';

import { LineageService } from '../../tests/services/lineage.service';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';
import { RecallService } from '../../tests/services/recall.service';
import { RememberService } from '../../tests/services/remember.service';
import { StepService } from '../../tests/services/step.service';
import { AdmitService } from '../../tests/services/admit.service';
const CLAUDE = {
  provider: 'claude-code' as const,
  model: 'claude-opus-5-5',
  effort: 'high' as const,
  permissionMode: 'acceptEdits' as const,
  allowedTools: [],
  disallowedTools: [],
};

const CODEX = {
  provider: 'codex' as const,
  model: 'gpt-5.5',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};

const AT = '2026-11-27T09:00:00.000Z';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-delegate-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um chat do Claude Code com um agente, delegado por outro chat (ou, sem ele, da pessoa). */
function chat(id: string, slug: string, parent?: string): Chat {
  return {
    id,
    title: '',
    runtime: CLAUDE,
    createdAt: AT,
    subject: { kind: 'agent', slug },
    parent,
  };
}

/** O chat livre da pessoa, sem agente. */
const FREE: Chat = { id: 'livre', title: '', runtime: CLAUDE, createdAt: AT };

/** Um agente do Claude Code, sem descrição nem prompt. */
function agent(slug: string, name: string) {
  return { slug, name, description: '', runtime: CLAUDE, systemPrompt: '' };
}

/**
 * Os agentes `chefe`, `redator`, `arte` e `revisor`. A sala `jornal`, liderada pelo `chefe` (com o
 * redator e a arte), liga o redator ao revisor por uma chamada e a arte ao chefe por um relato. O
 * chefe recebeu uma tarefa da pessoa (`pauta`) e a passou ao redator (`texto`).
 */
function world() {
  const config = root();
  const secret = root();
  const registry = new RegistryRepository(new FsAdapter(secret));
  registry.add({ id: 'claude-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' });
  const definitions = new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/'));
  definitions.write(agent('chefe', 'Chefe'));
  definitions.write(agent('redator', 'Redator'));
  definitions.write(agent('arte', 'Arte'));
  definitions.write(agent('revisor', 'Revisor'));
  const plans = new PlansRepository(new FsAdapter(config), new FsAdapter('/'));
  plans.write({
    slug: 'jornal',
    name: 'Jornal',
    description: '',
    lead: 'chefe',
    members: ['chefe', 'redator', 'arte'],
    links: [
      { from: 'redator', to: 'revisor', kind: 'call' },
      { from: 'arte', to: 'chefe', kind: 'report' },
    ],
    brief: '',
  });
  const transcripts = new TranscriptsRepository(new FsAdapter(config));
  const links = new LinksRepository(new FsAdapter(secret));
  transcripts.save(FREE);
  transcripts.save(chat('pauta', 'chefe', 'livre'));
  transcripts.save(chat('texto', 'redator', 'pauta'));
  const lineup = new LineupService(
    plans,
    registry,
    new CastService(
      definitions,
      new MineService(new PersonService(new GitMock([])), new PeopleRepository(new FsAdapter('/'))),
    ),
    new SeatService(
      new BindingsRepository(new FsAdapter(secret)),
      registry,
      new MineService(new PersonService(new GitMock([])), new PeopleRepository(new FsAdapter('/'))),
    ),
  );
  const create = new CreateService(transcripts, links, new FixedMock(AT), lineup);
  // Um projeto (um repositório com as branches main e develop, na main) e as cópias das tarefas.
  const project = root();
  const copies = root();
  const git = new GitMock([project], 'Ana Souza', { all: ['main', 'develop'], current: 'main' });
  const records = new RecordsRepository(new FsAdapter(secret));
  const assign = new AssignService(
    git,
    new BranchesService(git, new ManifestsRepository(new FsAdapter('/'))),
    new CheckoutService(git, new FsAdapter(copies), new FixedMock(AT)),
    records,
  );
  const delegate = new DelegateService(
    new ReachService(definitions, plans, transcripts),
    new HandoffService(
      create,
      new WorkplaceService(assign, new OwnService(records)),
      new GuardService(git),
      transcripts,
    ),
    new RoundsService(
      definitions,
      new EvalsService(
        definitions,
        new SupervisorMock(),
        checks(new GitMock([]), root()),
        new GroundService(new GuardService(git)),
      ),
      transcripts,
      new FixedMock(),
    ),
  );
  const launched: (readonly [string, string])[] = [];
  const launch: Launch = (id, text) => {
    launched.push([id, text]);
    return Promise.resolve({
      ok: true,
      value: Promise.resolve({ ok: true, value: { ok: true, text: 'Pronto.' } }),
    });
  };
  return { delegate, launch, launched, transcripts, project, copies, git, records };
}

/** Os agentes que a ferramenta lista, pela descrição dela. */
function listed(result: Result<Calls | null, AppError>): string | undefined {
  return String(result.ok && result.value?.description).split('Agentes (agent):\n')[1];
}

/** O que a ferramenta diz ao modelo antes da lista dos agentes, pela descrição dela. */
function instructed(result: Result<Calls | null, AppError>): string | undefined {
  return String(result.ok && result.value?.description).split('\n\nAgentes (agent):')[0];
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

describe('DelegateService', () => {
  test('[DELEGA-BUS-U01] a chat of Codex delegates like one of Claude Code; a chat with a room delegates to no one', () => {
    const { delegate, launch } = world();
    const codex: Chat = { id: 'solto', title: '', runtime: CODEX, createdAt: AT };
    const room: Chat = { ...FREE, id: 'sala', subject: { kind: 'room', slug: 'jornal' } };
    expect(listed(delegate.execute(codex, launch))).toBe(
      '- `arte`: Arte\n- `chefe`: Chefe\n- `redator`: Redator\n- `revisor`: Revisor',
    );
    expect(delegate.execute(room, launch)).toStrictEqual({ ok: true, value: null });
  });

  test('[DELEGA-BUS-U02] the person delegates to any agent but the one of the chat, and the task goes on without waiting', async () => {
    const { delegate, launch, launched, transcripts } = world();
    const free = delegate.execute(FREE, launch);
    const own = delegate.execute(chat('direto', 'arte'), launch);
    expect(listed(free)).toBe(
      '- `arte`: Arte\n- `chefe`: Chefe\n- `redator`: Redator\n- `revisor`: Revisor',
    );
    expect(listed(own)).toBe('- `chefe`: Chefe\n- `redator`: Redator\n- `revisor`: Revisor');
    const calls = free.ok && free.value;
    expect(await (calls && calls.start({ agent: 'chefe', task: 'Feche a edição' }))).toBe(
      'Tarefa passada a Chefe (conversation: 2026-11-27-t1). Ele trabalha num chat próprio, na barra lateral, onde a pessoa acompanha. Não espere por ele: termine o seu turno contando à pessoa o que delegou.',
    );
    expect(launched).toStrictEqual([['2026-11-27-t1', 'Feche a edição']]);
    expect(transcripts.read('2026-11-27-t1')).toStrictEqual({
      ok: true,
      value: chat('2026-11-27-t1', 'chefe', 'livre'),
    });
  });

  test('[DELEGA-BUS-U03] an agent with a delegated task passes parts to the agents the rooms link it to, and waits for each', async () => {
    const { delegate, launch, transcripts } = world();
    const lead = delegate.execute(chat('pauta', 'chefe', 'livre'), launch);
    const writer = delegate.execute(chat('texto', 'redator', 'pauta'), launch);
    expect(listed(lead)).toBe('- `arte`: Arte\n- `redator`: Redator');
    expect(listed(writer)).toBe('- `revisor`: Revisor');
    const calls = writer.ok && writer.value;
    expect(await (calls && calls.start({ agent: 'revisor', task: 'Revise o texto' }))).toBe(
      'Revisor respondeu (conversation: 2026-11-27-t1):\n\nPronto.',
    );
    expect(transcripts.read('2026-11-27-t1')).toStrictEqual({
      ok: true,
      value: chat('2026-11-27-t1', 'revisor', 'texto'),
    });
  });

  test('[DELEGA-BUS-U04] an agent never passes work up its own chain, and with no one left it delegates to no one', () => {
    const { delegate, launch } = world();
    const art = delegate.execute(chat('ilustra', 'arte', 'pauta'), launch);
    const back = delegate.execute(chat('volta', 'chefe', 'texto'), launch);
    expect(art).toStrictEqual({ ok: true, value: null });
    expect(listed(back)).toBe('- `arte`: Arte');
  });

  test('[DELEGA-BUS-U05] the person delegates in a project: the task gets a worktree of its own, on a new branch from the current one', async () => {
    const { delegate, launch, transcripts, project, copies, git, records } = world();
    new DefinitionsRepository(new FsAdapter(root()), new FsAdapter('/')).write(
      agent('dev', 'Dev'),
      project,
    );
    const own: Chat = { ...FREE, id: 'projeto', project };
    const calls = delegate.execute(own, launch);
    expect(listed(calls)).toBe('- `dev`: Dev');
    const started = calls.ok && calls.value;
    const worktree = {
      path: join(copies, 'rode-os-testes-t1'),
      branch: 'verbo/rode-os-testes',
      from: 'main',
    };
    const told =
      'Tarefa passada a Dev (conversation: 2026-11-27-t1). Ele trabalha numa cópia de trabalho só desta tarefa, na branch verbo/rode-os-testes (saída de main), e num chat próprio, na barra lateral, onde a pessoa acompanha. Não espere por ele: termine o seu turno contando à pessoa o que delegou.';
    expect(
      await (started &&
        (await started.start({
          agent: 'dev',
          task: 'Rode a bateria toda.',
          name: 'Rode os testes',
        }))),
    ).toBe(told);
    expect(transcripts.read('2026-11-27-t1')).toStrictEqual({
      ok: true,
      value: { ...chat('2026-11-27-t1', 'dev', 'projeto'), project, worktree },
    });
    expect(git.worktrees).toStrictEqual([
      { path: worktree.path, checkout: { from: 'main', branch: 'verbo/rode-os-testes' } },
    ]);
    expect(records.all()).toStrictEqual({
      ok: true,
      value: [
        {
          id: 'rode-os-testes-t1',
          project,
          name: 'Rode os testes',
          path: worktree.path,
          from: 'main',
          branch: 'verbo/rode-os-testes',
          ports: {},
          open: null,
          prepared: false,
          created: AT,
          kind: 'task',
        },
      ],
    });
    // Mais uma mensagem à mesma tarefa continua na mesma cópia, sem criar outra.
    expect(
      await (started &&
        (await started.start({ agent: 'dev', task: 'E o lint?', conversation: '2026-11-27-t1' }))),
    ).toBe(told);
    expect(git.worktrees.length).toBe(1);
  });

  test('[DELEGA-BUS-U06] the task leaves from the base of the project, with the name it was given, and the agents it calls work in the same copy', async () => {
    const { delegate, launch, transcripts, project, copies, git } = world();
    new ManifestsRepository(new FsAdapter('/')).write(project, {
      version: 1,
      name: 'Loja',
      base: 'develop',
    });
    new DefinitionsRepository(new FsAdapter(root()), new FsAdapter('/')).write(
      agent('dev', 'Dev'),
      project,
    );
    const calls = delegate.execute({ ...FREE, id: 'projeto', project }, launch);
    const started = calls.ok && calls.value;
    await (started &&
      (await started.start({
        agent: 'dev',
        task: '\n## Corrija o login quando a senha expira e a sessão cai no meio do pagamento\nDetalhes: …',
        name: 'Login com senha expirada',
      })));
    const worktree = {
      path: join(copies, 'login-com-senha-expirada-t1'),
      branch: 'verbo/login-com-senha-expirada',
      from: 'develop',
    };
    expect(transcripts.read('2026-11-27-t1')).toStrictEqual({
      ok: true,
      value: { ...chat('2026-11-27-t1', 'dev', 'projeto'), project, worktree },
    });
    const writer = delegate.execute({ ...chat('texto', 'redator', 'pauta'), worktree }, launch);
    const nested = writer.ok && writer.value;
    await (nested && nested.start({ agent: 'revisor', task: 'Revise o texto' }));
    expect(transcripts.read('2026-11-27-t2')).toStrictEqual({
      ok: true,
      value: { ...chat('2026-11-27-t2', 'revisor', 'texto'), worktree },
    });
    expect(git.worktrees.length).toBe(1);
  });

  test('[DELEGA-BUS-U07] with no copy for the task, the agent does not get it, and nothing runs', async () => {
    const { delegate, launch, launched, transcripts, copies } = world();
    const stranger = root();
    new DefinitionsRepository(new FsAdapter(root()), new FsAdapter('/')).write(
      agent('dev', 'Dev'),
      stranger,
    );
    const calls = delegate.execute({ ...FREE, id: 'fora', project: stranger }, launch);
    const started = calls.ok && calls.value;
    expect(
      await (started &&
        (await started.start({ agent: 'dev', task: 'Rode', name: 'Rode os testes' }))),
    ).toBe(
      `Dev não recebeu a tarefa: a cópia de trabalho dela não foi criada (${stranger} não está num repositório git.).`,
    );
    expect(launched).toStrictEqual([]);
    expect(transcripts.read('2026-11-27-t1').ok).toBe(false);
    expect(readdirSync(copies)).toStrictEqual([]);
  });

  test('[DELEGA-BUS-U08] the tool tells the person that each new task gets its own copy, and an agent of the line that it shares its own', () => {
    const { delegate, launch } = world();
    const brief =
      'O agente não vê esta conversa: escreva a tarefa completa, com todo o contexto de que ele precisa. Para mandar mais uma mensagem a um agente que você já chamou, passe em `conversation` o id que a chamada deu.';
    expect(instructed(delegate.execute(FREE, launch))).toStrictEqual(
      [
        'Passa uma tarefa a um agente do Verbo ADE. O agente trabalha sozinho, num chat próprio que aparece na barra lateral, onde a pessoa acompanha; você não espera por ele. Delegue quando a tarefa (ou uma parte dela) é do papel de um agente, pelo que cada um faz na lista abaixo, ou quando a pessoa pedir. Um agente que coordena outros reparte o trabalho com eles do jeito dele.',
        brief,
        'Numa tarefa nova num projeto, dê em `name` o nome dela pelo que ela entrega, em poucas palavras (ex.: "revogar chaves de API"): cada delegação nova ganha por ele uma cópia de trabalho e uma branch próprias, mesmo quando esta conversa trabalha numa worktree, e é por ele que a pessoa a encontra depois. A cópia nova sai da base do projeto, não da branch da worktree desta conversa.',
      ].join('\n\n'),
    );
    expect(instructed(delegate.execute(chat('texto', 'redator', 'pauta'), launch))).toStrictEqual(
      [
        'Passa uma parte do seu trabalho a um agente e espera ele terminar: a resposta dele volta aqui para você continuar com ela. Delegue o que é do papel de outro agente (pelo que cada um faz, na lista abaixo) e junte os resultados na sua resposta.',
        brief,
        'O agente chamado trabalha na mesma cópia de trabalho que você, quando há uma (a mesma pasta e a mesma branch): `name` não cria cópia nem branch.',
      ].join('\n\n'),
    );
  });
});
