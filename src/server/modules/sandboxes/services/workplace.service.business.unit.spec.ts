import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { BranchesService } from '../../projects/services/branches.service';
import { RecordsRepository } from '../repositories/records.repository';
import { AssignService } from './assign.service';
import { CheckoutService } from './checkout.service';
import { OwnService } from './own.service';
import { WorkplaceService } from './workplace.service';

const AT = '2026-12-01T10:00:00.000Z';
const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-workplace-'));
  roots.push(dir);
  return dir;
}

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** Um projeto (com as branches dadas, na main), a pasta das cópias e os registros. */
function world(branches: string[] = ['main']) {
  const repo = folder();
  const copies = folder();
  const git = new FixedMock([repo], 'Ana Souza', { all: branches, current: 'main' });
  const records = new RecordsRepository(new FsAdapter(folder()));
  const assign = new AssignService(
    git,
    new BranchesService(git, new ManifestsRepository(new FsAdapter('/'))),
    new CheckoutService(git, new FsAdapter(copies), new FixedClock(AT)),
    records,
  );
  return {
    repo,
    copies,
    git,
    records,
    workplace: new WorkplaceService(assign, new OwnService(records)),
  };
}

/** O chat da pessoa no projeto. */
function person(project: string): Chat {
  return {
    id: 'pessoa',
    title: '',
    createdAt: AT,
    project,
    runtime: {
      provider: 'claude-code',
      model: 'claude-opus-5-5',
      effort: 'high',
      permissionMode: 'default',
      allowedTools: [],
      disallowedTools: [],
    },
  };
}

/** Um agente da linha: o chat que o líder (`lider`) abriu com ele, no projeto. */
function member(project: string): Chat {
  return { ...person(project), id: 'agente', parent: 'lider' };
}

const COPY = { path: '/copias/busca-t1', branch: 'verbo/busca', from: 'main' };

/** O registro da worktree que o chat dado criou para iterar (`create_worktree`), na `COPY`. */
function iterating(project: string, chat: string): SandboxRecord {
  return {
    id: 'busca-t1',
    project,
    name: 'Busca',
    path: COPY.path,
    from: 'main',
    branch: 'verbo/busca',
    ports: {},
    open: null,
    prepared: false,
    created: AT,
    kind: 'task',
    chat,
  };
}

describe('WorkplaceService', () => {
  test('[SBWRKS-BUS-U01] an agent of the line already in a copy, its own or one it created to iterate, keeps it', async () => {
    const { repo, records, workplace, git } = world();
    expect(await workplace.execute({ ...member(repo), worktree: COPY }, 'Outra')).toStrictEqual({
      ok: true,
      value: { worktree: COPY, fresh: false },
    });
    records.put(iterating(repo, 'agente'));
    expect(await workplace.execute(member(repo), 'Outra')).toStrictEqual({
      ok: true,
      value: { worktree: COPY, fresh: false },
    });
    expect(git.worktrees).toStrictEqual([]);
  });

  test('[SBWRKS-BUS-U02] the person delegating in a project gets a new copy with the name; without one, it is asked', async () => {
    const { repo, copies, workplace } = world();
    const path = join(copies, 'busca-por-cep-t1');
    expect(await workplace.execute(person(repo), ' Busca por CEP ')).toStrictEqual({
      ok: true,
      value: { worktree: { path, branch: 'verbo/busca-por-cep', from: 'main' }, fresh: true },
    });
    const unnamed = await workplace.execute(person(repo), 'ab');
    expect(!unnamed.ok && unnamed.error.code).toBe('unnamed-task');
  });

  test('[SBWRKS-BUS-U03] outside a project, or an agent without a copy, works in none', async () => {
    const { repo, workplace } = world();
    const none = { ok: true, value: { worktree: null, fresh: false } };
    expect(await workplace.execute({ ...person(repo), project: undefined })).toStrictEqual(none);
    expect(await workplace.execute({ ...person(repo), parent: 'lider' })).toStrictEqual(none);
  });

  test('[SBWRKS-BUS-U04] the person in a worktree still gets a new copy with the name, not the one the chat works in', async () => {
    const { repo, copies, workplace, git } = world();
    const path = join(copies, 'busca-t1');
    expect(await workplace.execute({ ...person(repo), worktree: COPY }, 'Busca')).toStrictEqual({
      ok: true,
      value: { worktree: { path, branch: 'verbo/busca', from: 'main' }, fresh: true },
    });
    expect(git.worktrees).toStrictEqual([
      { path, checkout: { from: 'main', branch: 'verbo/busca' } },
    ]);
  });

  test('[SBWRKS-BUS-U05] the person with a worktree created to iterate gets a new copy, not that one', async () => {
    const { repo, copies, records, workplace, git } = world();
    records.put(iterating(repo, 'pessoa'));
    const path = join(copies, 'revisar-busca-t1');
    expect(await workplace.execute(person(repo), 'Revisar busca')).toStrictEqual({
      ok: true,
      value: { worktree: { path, branch: 'verbo/revisar-busca', from: 'main' }, fresh: true },
    });
    expect(git.syncs).toStrictEqual([{ folder: repo, base: 'main' }]);
  });

  test('[SBWRKS-BUS-U06] two delegations in a row with the same name get different branches and folders', async () => {
    const branches = ['main'];
    const { repo, copies, workplace } = world(branches);
    expect(await workplace.execute(person(repo), 'Busca')).toStrictEqual({
      ok: true,
      value: {
        worktree: { path: join(copies, 'busca-t1'), branch: 'verbo/busca', from: 'main' },
        fresh: true,
      },
    });
    // A branch da primeira já existe no repositório quando a segunda é criada.
    branches.push('verbo/busca');
    expect(await workplace.execute(person(repo), 'Busca')).toStrictEqual({
      ok: true,
      value: {
        worktree: { path: join(copies, 'busca-t2'), branch: 'verbo/busca-2', from: 'main' },
        fresh: true,
      },
    });
  });

  test('[SBWRKS-BUS-U07] the person in a worktree without a name is asked for it, and nothing is created', async () => {
    const { repo, records, workplace, git } = world();
    expect(await workplace.execute({ ...person(repo), worktree: COPY }, 'ab')).toStrictEqual({
      ok: false,
      error: {
        code: 'unnamed-task',
        message:
          'A tarefa ganha uma cópia de trabalho nova e precisa de um nome: chame de novo com `name`, o que ela entrega em poucas palavras (ex.: "revogar chaves de API"). Ele vira a branch verbo/<nome>.',
      },
    });
    expect(git.worktrees).toStrictEqual([]);
    expect(git.syncs).toStrictEqual([]);
    expect(records.all()).toStrictEqual({ ok: true, value: [] });
  });
});
