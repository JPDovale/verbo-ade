import { mkdtempSync, rmSync } from 'node:fs';
import { GuardService } from '../../sandboxes/services/guard.service';
import { DispatchService } from './dispatch.service';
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
import { RoundsService } from './rounds.service';
import { EvalsService } from '../../tests/services/evals.service';
import { GroundService } from '../../tests/services/ground.service';
import { ScriptedMock as SupervisorMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { PlansRepository } from '../../rooms/repositories/plans.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { TurnsRepository } from '../repositories/turns.repository';
import { ContinueService } from './continue.service';
import type { Launch } from '../../../../shared/schemas/chat.schema';
import { ReachService } from './reach.service';

import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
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

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-continue-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um chat com o agente dado, nascido no dia dado, delegado por `parent` (sem ele, da pessoa). */
function chat(id: string, slug: string, day: string, parent?: string): Chat {
  return {
    id,
    title: '',
    runtime: CLAUDE,
    createdAt: `2026-11-${day}T09:00:00.000Z`,
    subject: { kind: 'agent', slug },
    parent,
  };
}

/** O chat livre da pessoa, sem projeto. */
const FREE: Chat = {
  id: 'livre',
  title: '',
  runtime: CLAUDE,
  createdAt: '2026-11-20T09:00:00.000Z',
};

const AT = '2026-11-28T09:00:00.000Z';
const WORKTREE = { path: '/sandboxes/busca-t1', branch: 'verbo/busca', from: 'main' };

/**
 * Os agentes `dev` e `revisor`; a sala `time`, liderada pelo dev, com o revisor. As conversas, da
 * mais velha à mais nova: `sem-nada` (o dev, sem mensagens), `quebrou` (o revisor, com erro),
 * `pronta` (o dev, terminou), `caiu` (o dev, parou no meio de um turno, numa cópia de trabalho),
 * `rodando` (o revisor, trabalhando agora) e, num projeto, `longe` (o dev).
 */
function world(
  reply: Result<{ ok: boolean; text: string }, AppError> = {
    ok: true,
    value: { ok: true, text: 'Feito.' },
  },
) {
  const config = root();
  const definitions = new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/'));
  definitions.write({
    slug: 'dev',
    name: 'Dev',
    description: '',
    runtime: CLAUDE,
    systemPrompt: '',
  });
  definitions.write({
    slug: 'revisor',
    name: 'Revisor',
    description: '',
    runtime: CLAUDE,
    systemPrompt: '',
  });
  const plans = new PlansRepository(new FsAdapter(config), new FsAdapter('/'));
  plans.write({
    slug: 'time',
    name: 'Time',
    description: '',
    lead: 'dev',
    members: ['dev', 'revisor'],
    links: [],
    brief: '',
  });
  const transcripts = new TranscriptsRepository(new FsAdapter(config));
  transcripts.save(FREE);
  transcripts.save(chat('sem-nada', 'dev', '21'));
  transcripts.save(chat('quebrou', 'revisor', '22', 'livre'));
  transcripts.append('quebrou', { type: 'user', at: AT, text: 'Revise', images: [] });
  transcripts.append('quebrou', { type: 'end', at: AT, ok: false });
  transcripts.save({ ...chat('pronta', 'dev', '23', 'livre'), title: 'Busca por CEP' });
  transcripts.append('pronta', { type: 'user', at: AT, text: 'Faça', images: [] });
  transcripts.append('pronta', { type: 'end', at: AT, ok: true });
  transcripts.save({ ...chat('caiu', 'dev', '24', 'livre'), worktree: WORKTREE });
  transcripts.append('caiu', { type: 'user', at: AT, text: 'Faça', images: [] });
  transcripts.append('caiu', { type: 'text', at: AT, text: 'Começando…' });
  transcripts.save(chat('rodando', 'revisor', '25', 'livre'));
  transcripts.save({ ...chat('longe', 'dev', '26'), project: '/repos/loja' });
  const turns = new TurnsRepository();
  turns.start('rodando');
  const launched: (readonly [string, string])[] = [];
  const launch: Launch = (id, text) => {
    launched.push([id, text]);
    return Promise.resolve({ ok: true, value: Promise.resolve(reply) });
  };
  const resume = new ContinueService(
    new ReachService(definitions, plans, transcripts),
    transcripts,
    turns,
    new DispatchService(
      new GuardService(
        new GitMock([WORKTREE.path], 'Ana Souza', { all: ['main'], current: WORKTREE.branch }),
      ),
      new RoundsService(
        definitions,
        new EvalsService(
          definitions,
          new SupervisorMock(),
          checks(new GitMock([]), root()),
          new GroundService(new GuardService(new GitMock([]))),
        ),
        transcripts,
        new FixedMock(),
      ),
    ),
  );
  return { resume, launch, launched, transcripts };
}

/** Um turno que nem começa: o chat está ocupado. */
const refusing: Launch = () =>
  Promise.resolve({ ok: false, error: { code: 'busy', message: 'Ocupado.' } });

/** A ferramenta, quando há. */
function toolOf(result: Result<AppTool | null, AppError>): AppTool | undefined {
  return (result.ok && result.value) || undefined;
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

describe('ContinueService', () => {
  test('[CONTIN-BUS-U01] the person sees the conversations of agents of the place, newest first, with where each one stopped', () => {
    const { resume, launch } = world();
    const tool = toolOf(resume.execute(FREE, launch));
    expect(tool?.name).toBe('continue_agent');
    expect(tool?.description.split('\n\n').slice(1)).toStrictEqual([
      'Você não espera por ele: ele segue no chat dele, na barra lateral, onde a pessoa acompanha.',
      [
        'Conversas que você pode retomar (conversation), das mais novas para as mais antigas:',
        '- `rodando`: Revisor — sem título · trabalhando agora',
        '- `caiu`: Dev — sem título · parou no meio de um turno · branch verbo/busca',
        '- `pronta`: Dev — "Busca por CEP" · terminou o último turno',
        '- `quebrou`: Revisor — sem título · parou com erro',
        '- `sem-nada`: Dev — sem título · ainda sem mensagens',
      ].join('\n'),
    ]);
    expect(Object.keys(tool?.input.shape ?? {})).toStrictEqual(['conversation', 'message']);
  });

  test('[CONTIN-BUS-U02] the person resumes a stopped conversation, and the agent goes on in it without anyone waiting', async () => {
    const { resume, launch, launched } = world();
    const tool = toolOf(resume.execute(FREE, launch));
    expect(await tool?.start({ conversation: 'caiu', message: 'Continue de onde parou.' })).toBe(
      'Dev retomou a conversa caiu e segue nela, no chat dele, na barra lateral. Não espere por ele: termine o seu turno contando à pessoa o que retomou.',
    );
    expect(launched).toStrictEqual([['caiu', 'Continue de onde parou.']]);
  });

  test('[CONTIN-BUS-U03] an agent with a delegated task resumes the agents it reaches and waits for the reply', async () => {
    const { resume, launch, launched } = world();
    const lead = chat('lider', 'dev', '27', 'livre');
    const tool = toolOf(resume.execute(lead, launch));
    expect(tool?.description.split('\n\n').slice(1)).toStrictEqual([
      'Você espera ele terminar: a resposta dele volta aqui.',
      [
        'Conversas que você pode retomar (conversation), das mais novas para as mais antigas:',
        '- `rodando`: Revisor — sem título · trabalhando agora',
        '- `quebrou`: Revisor — sem título · parou com erro',
      ].join('\n'),
    ]);
    expect(await tool?.start({ conversation: 'quebrou', message: 'Tente de novo.' })).toBe(
      'Revisor retomou e respondeu (conversation: quebrou):\n\nFeito.',
    );
    expect(launched).toStrictEqual([['quebrou', 'Tente de novo.']]);
  });

  test('[CONTIN-BUS-U04] one that is running, out of reach or unknown is not resumed, and says why', async () => {
    const { resume, launch, launched } = world();
    const tool = toolOf(resume.execute(chat('lider', 'dev', '27', 'livre'), launch));
    expect(await tool?.start({ conversation: 'rodando', message: 'Siga' })).toBe(
      'Revisor ainda está trabalhando na conversa rodando: espere ela terminar.',
    );
    expect(await tool?.start({ conversation: 'pronta', message: 'Siga' })).toBe(
      'A conversa pronta não é de um agente que você pode retomar daqui: veja a lista na descrição.',
    );
    expect(await tool?.start({ conversation: 'sumida', message: 'Siga' })).toBe(
      'A conversa sumida não é de um agente que você pode retomar daqui: veja a lista na descrição.',
    );
    expect(await tool?.start({ conversation: 'quebrou' })).toBe(
      'Diga a conversa (conversation) e o que o agente deve fazer (message).',
    );
    expect(launched).toStrictEqual([]);
  });

  test('[CONTIN-BUS-U05] a turn that does not start says why; a room, or a place with nothing to resume, has no tool', async () => {
    const { resume } = world();
    const tool = toolOf(resume.execute(FREE, refusing));
    expect(await tool?.start({ conversation: 'pronta', message: 'Siga' })).toBe(
      'Dev não retomou a conversa: Ocupado.',
    );
    const room: Chat = { ...FREE, id: 'sala', subject: { kind: 'room', slug: 'time' } };
    const empty: Chat = { ...FREE, id: 'vazio', project: '/repos/outro' };
    expect(resume.execute(room, refusing)).toStrictEqual({ ok: true, value: null });
    expect(resume.execute(empty, refusing)).toStrictEqual({ ok: true, value: null });
  });

  test('[CONTIN-BUS-U06] an archived conversation is not in the list', () => {
    const { resume, launch, transcripts } = world();
    transcripts.save({ ...chat('arquivada', 'dev', '27', 'livre'), archivedAt: AT });
    const tool = toolOf(resume.execute(FREE, launch));
    expect(tool?.description.split('\n\n').slice(2)).toStrictEqual([
      [
        'Conversas que você pode retomar (conversation), das mais novas para as mais antigas:',
        '- `rodando`: Revisor — sem título · trabalhando agora',
        '- `caiu`: Dev — sem título · parou no meio de um turno · branch verbo/busca',
        '- `pronta`: Dev — "Busca por CEP" · terminou o último turno',
        '- `quebrou`: Revisor — sem título · parou com erro',
        '- `sem-nada`: Dev — sem título · ainda sem mensagens',
      ].join('\n'),
    ]);
  });

  test('[CONTIN-BUS-U07] a place with only archived conversations has no tool', () => {
    const { resume, launch, transcripts } = world();
    transcripts.save({
      ...chat('guardada', 'dev', '27'),
      project: '/repos/arquivo',
      archivedAt: AT,
    });
    const place: Chat = { ...FREE, id: 'vazio', project: '/repos/arquivo' };
    expect(resume.execute(place, launch)).toStrictEqual({ ok: true, value: null });
  });

  test('[CONTIN-BUS-U08] an archived conversation is not resumed, and the agent is told to start a new one', async () => {
    const { resume, launch, launched, transcripts } = world();
    transcripts.save({ ...chat('arquivada', 'dev', '27', 'livre'), archivedAt: AT });
    const tool = toolOf(resume.execute(FREE, launch));
    expect(await tool?.start({ conversation: 'arquivada', message: 'Continue.' })).toBe(
      'A conversa arquivada está arquivada e não pode ser retomada: para continuar o trabalho, use delegate sem `conversation` para começar uma conversa nova.',
    );
    expect(launched).toStrictEqual([]);
  });
});
