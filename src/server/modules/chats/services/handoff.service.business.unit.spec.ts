import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { GuardService } from '../../sandboxes/services/guard.service';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { PeopleRepository } from '../../projects/repositories/people.repository';
import { BranchesService } from '../../projects/services/branches.service';
import { CastService } from '../../projects/services/cast.service';
import { MineService } from '../../projects/services/mine.service';
import { PersonService } from '../../projects/services/person.service';
import { PlansRepository } from '../../rooms/repositories/plans.repository';
import { RecordsRepository } from '../../sandboxes/repositories/records.repository';
import { OwnService } from '../../sandboxes/services/own.service';
import { WorkplaceService } from '../../sandboxes/services/workplace.service';
import { AssignService } from '../../sandboxes/services/assign.service';
import { CheckoutService } from '../../sandboxes/services/checkout.service';
import { LinksRepository } from '../repositories/links.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { CreateService } from './create.service';
import { HandoffService } from './handoff.service';
import { LineupService } from './lineup.service';
import { SeatService } from './seat.service';

const CLAUDE = {
  provider: 'claude-code' as const,
  model: 'claude-opus-5-5',
  effort: 'high' as const,
  permissionMode: 'acceptEdits' as const,
  allowedTools: [],
  disallowedTools: [],
};

const AT = '2026-11-28T09:00:00.000Z';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-handoff-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** O agente `dev`, do Claude Code. */
const DEV = { slug: 'dev', name: 'Dev', description: '', runtime: CLAUDE, systemPrompt: '' };

/** O chat livre da pessoa, sem projeto. */
const FREE: Chat = { id: 'livre', title: '', runtime: CLAUDE, createdAt: AT };

/**
 * O agente `dev` na pasta de configuração e num projeto (um repositório na main), uma conta do
 * Claude Code e a pasta das cópias das tarefas.
 */
function world() {
  const config = root();
  const secret = root();
  const project = root();
  const copies = root();
  new RegistryRepository(new FsAdapter(secret)).add({
    id: 'claude-casa',
    provider: 'claude-code',
    label: 'Casa',
    auth: 'subscription',
  });
  const definitions = new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/'));
  definitions.write(DEV);
  definitions.write(DEV, project);
  const plans = new PlansRepository(new FsAdapter(config), new FsAdapter('/'));
  const transcripts = new TranscriptsRepository(new FsAdapter(config));
  const lineup = new LineupService(
    plans,
    new RegistryRepository(new FsAdapter(secret)),
    new CastService(
      definitions,
      new MineService(new PersonService(new GitMock([])), new PeopleRepository(new FsAdapter('/'))),
    ),
    new SeatService(
      new BindingsRepository(new FsAdapter(secret)),
      new RegistryRepository(new FsAdapter(secret)),
      new MineService(new PersonService(new GitMock([])), new PeopleRepository(new FsAdapter('/'))),
    ),
  );
  const links = new LinksRepository(new FsAdapter(secret));
  const create = new CreateService(transcripts, links, new FixedMock(AT), lineup);
  const git = new GitMock([project]);
  // A cópia de quem já trabalha numa (`busca`), na branch da tarefa.
  const copy = new GitMock(['/sandboxes/busca-t1'], 'Ana Souza', {
    all: ['main'],
    current: 'verbo/busca',
  });
  const records = new RecordsRepository(new FsAdapter(secret));
  const assign = new AssignService(
    git,
    new BranchesService(git, new ManifestsRepository(new FsAdapter('/'))),
    new CheckoutService(git, new FsAdapter(copies), new FixedMock(AT)),
    records,
  );
  return {
    handoff: new HandoffService(
      create,
      new WorkplaceService(assign, new OwnService(records)),
      new GuardService(copy),
      transcripts,
    ),
    copy,
    transcripts,
    project,
    copies,
    git,
    records,
  };
}

/** O chat do `dev` com a tarefa, como fica gravado. */
function child(id: string, parent: string): Chat {
  return {
    id,
    title: '',
    runtime: CLAUDE,
    createdAt: AT,
    subject: { kind: 'agent', slug: 'dev' },
    parent,
  };
}

describe('HandoffService', () => {
  test('[HANDOF-BUS-U01] outside a project the task goes to a new chat of the agent, with no copy', async () => {
    const { handoff, transcripts, copies } = world();
    expect(await handoff.execute(FREE, DEV, 'Rode os testes')).toStrictEqual({
      ok: true,
      value: { id: '2026-11-28-t1', worktree: null },
    });
    expect(transcripts.read('2026-11-28-t1')).toStrictEqual({
      ok: true,
      value: child('2026-11-28-t1', 'livre'),
    });
    expect(readdirSync(copies)).toStrictEqual([]);
  });

  test('[HANDOF-BUS-U02] the person delegating in a project gives the task a copy with the name it was given', async () => {
    const { handoff, transcripts, project, copies, records, git } = world();
    const worktree = {
      path: join(copies, 'aceitar-cep-com-e-sem-traco-t1'),
      branch: 'verbo/aceitar-cep-com-e-sem-traco',
      from: 'main',
    };
    expect(
      await handoff.execute({ ...FREE, project }, DEV, '  Aceitar CEP com e sem traço '),
    ).toStrictEqual({
      ok: true,
      value: { id: '2026-11-28-t1', worktree },
    });
    expect(git.syncs).toStrictEqual([{ folder: project, base: 'main' }]);
    expect(transcripts.read('2026-11-28-t1')).toStrictEqual({
      ok: true,
      value: { ...child('2026-11-28-t1', 'livre'), project, worktree },
    });
    const saved = records.all();
    expect(saved.ok && saved.value.map((record) => [record.name, record.kind])).toStrictEqual([
      ['Aceitar CEP com e sem traço', 'task'],
    ]);
  });

  test('[HANDOF-BUS-U03] an agent already in a copy passes the same one to the agent it calls', async () => {
    const { handoff, transcripts, git } = world();
    const worktree = { path: '/sandboxes/busca-t1', branch: 'verbo/busca', from: 'main' };
    const caller: Chat = { ...child('busca', 'livre'), worktree };
    expect(await handoff.execute(caller, DEV, 'Revise')).toStrictEqual({
      ok: true,
      value: { id: '2026-11-28-t1', worktree },
    });
    expect(transcripts.read('2026-11-28-t1')).toStrictEqual({
      ok: true,
      value: { ...child('2026-11-28-t1', 'busca'), worktree },
    });
    expect(git.worktrees).toStrictEqual([]);
    expect(git.syncs).toStrictEqual([]);
  });

  test('[HANDOF-BUS-U04] with no copy, or no chat for the agent, the task is not handed and says why', async () => {
    const { handoff, copies } = world();
    const stranger = root();
    const gone = { ...DEV, slug: 'sumido', name: 'Sumido' };
    expect(await handoff.execute({ ...FREE, project: stranger }, DEV, 'Busca')).toStrictEqual({
      ok: false,
      error: {
        code: 'not-a-repository',
        message: `Dev não recebeu a tarefa: a cópia de trabalho dela não foi criada (${stranger} não está num repositório git.).`,
      },
    });
    expect(readdirSync(copies)).toStrictEqual([]);
    const refused = await handoff.execute({ ...FREE, id: 'outro' }, gone, 'Busca');
    expect(refused.ok).toBe(false);
    expect(!refused.ok && refused.error.message.startsWith('Sumido não recebeu a tarefa: ')).toBe(
      true,
    );
  });

  test('[HANDOF-BUS-U06] with the copy of the caller off its branch, nobody gets the task and no chat is left behind', async () => {
    const { handoff, transcripts, copy } = world();
    const worktree = { path: '/sandboxes/busca-t1', branch: 'verbo/outra', from: 'main' };
    const caller: Chat = { ...child('busca', 'livre'), worktree };
    const refused = await handoff.execute(caller, DEV, 'Corrija.');
    expect(refused.ok).toBe(false);
    expect(!refused.ok && refused.error.code).toBe('off-branch');
    expect(copy.worktrees).toStrictEqual([]);
    const archive = transcripts.list();
    expect(archive.ok && archive.value.chats.length).toBe(0);
  });

  test('[HANDOF-BUS-U07] a task waits for the base and opens neither a copy nor a chat if it cannot sync', async () => {
    const { handoff, transcripts, project, git, records } = world();
    git.syncError = { code: 'git-base-diverged', message: 'main e origin/main divergiram.' };
    expect(await handoff.execute({ ...FREE, project }, DEV, 'Busca')).toStrictEqual({
      ok: false,
      error: {
        code: 'git-base-diverged',
        message:
          'Dev não recebeu a tarefa: a cópia de trabalho dela não foi criada (main e origin/main divergiram.).',
      },
    });
    expect(git.worktrees).toStrictEqual([]);
    expect(records.all()).toStrictEqual({ ok: true, value: [] });
    expect(transcripts.list()).toStrictEqual({ ok: true, value: { chats: [], invalid: [] } });
  });

  test('[HANDOF-BUS-U08] a new copy without a name opens nothing and asks for the name', async () => {
    const { handoff, transcripts, project, git, records } = world();
    const refused = await handoff.execute({ ...FREE, project }, DEV);
    expect(!refused.ok && refused.error.code).toBe('unnamed-task');
    expect(!refused.ok && refused.error.message.includes('`name`')).toBe(true);
    expect(git.syncs).toStrictEqual([]);
    expect(records.all()).toStrictEqual({ ok: true, value: [] });
    expect(transcripts.list()).toStrictEqual({ ok: true, value: { chats: [], invalid: [] } });
  });

  test('[HANDOF-BUS-U09] the person iterating in a worktree they created delegates a task that gets a new copy, not that one', async () => {
    const { handoff, transcripts, project, copies, git, records } = world();
    records.put({
      id: 'busca-t1',
      project,
      name: 'Busca',
      path: '/sandboxes/busca-t1',
      from: 'main',
      branch: 'verbo/busca',
      ports: {},
      open: null,
      prepared: false,
      created: AT,
      kind: 'task',
      chat: 'livre',
    });
    const worktree = { path: join(copies, 'revise-t1'), branch: 'verbo/revise', from: 'main' };
    expect(await handoff.execute({ ...FREE, project }, DEV, 'Revise')).toStrictEqual({
      ok: true,
      value: { id: '2026-11-28-t1', worktree },
    });
    expect(transcripts.read('2026-11-28-t1')).toStrictEqual({
      ok: true,
      value: { ...child('2026-11-28-t1', 'livre'), project, worktree },
    });
    expect(git.worktrees).toStrictEqual([
      { path: worktree.path, checkout: { from: 'main', branch: 'verbo/revise' } },
    ]);
    expect(git.syncs).toStrictEqual([{ folder: project, base: 'main' }]);
  });

  test('[HANDOF-BUS-U10] an archived conversation of ours is refused before its copy is checked', async () => {
    const { handoff, transcripts } = world();
    const worktree = { path: '/sandboxes/busca-t1', branch: 'verbo/outra', from: 'main' };
    transcripts.save({ ...child('dev-1', 'livre'), worktree, archivedAt: AT });
    expect(await handoff.execute(FREE, DEV, undefined, 'dev-1')).toStrictEqual({
      ok: false,
      error: {
        code: 'archived',
        message:
          'A conversa dev-1 com Dev está arquivada e não pode ser retomada: chame sem `conversation` para abrir uma nova.',
      },
    });
  });

  test('[HANDOF-BUS-U11] the same conversation, unarchived, continues in its copy', async () => {
    const { handoff, transcripts } = world();
    const worktree = { path: '/sandboxes/busca-t1', branch: 'verbo/busca', from: 'main' };
    transcripts.save({ ...child('dev-1', 'livre'), worktree });
    expect(await handoff.execute(FREE, DEV, undefined, 'dev-1')).toStrictEqual({
      ok: true,
      value: { id: 'dev-1', worktree },
    });
  });

  test('[HANDOF-BUS-U12] the person working in a worktree delegates a task to a new copy, and a conversation of theirs continues in its own', async () => {
    const { handoff, transcripts, project, copies, git } = world();
    const person: Chat = {
      ...FREE,
      project,
      worktree: { path: '/sandboxes/pessoa-t1', branch: 'verbo/pessoa', from: 'main' },
    };
    const fresh = { path: join(copies, 'revise-t1'), branch: 'verbo/revise', from: 'main' };
    expect(await handoff.execute(person, DEV, 'Revise')).toStrictEqual({
      ok: true,
      value: { id: '2026-11-28-t1', worktree: fresh },
    });
    expect(git.worktrees).toStrictEqual([
      { path: fresh.path, checkout: { from: 'main', branch: 'verbo/revise' } },
    ]);
    const worktree = { path: '/sandboxes/busca-t1', branch: 'verbo/busca', from: 'main' };
    transcripts.save({ ...child('dev-1', 'livre'), project, worktree });
    expect(await handoff.execute(person, DEV, 'Outra', 'dev-1')).toStrictEqual({
      ok: true,
      value: { id: 'dev-1', worktree },
    });
    expect(git.worktrees).toStrictEqual([
      { path: fresh.path, checkout: { from: 'main', branch: 'verbo/revise' } },
    ]);
  });
});
