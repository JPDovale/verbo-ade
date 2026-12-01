import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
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

/** Um projeto, a pasta das cópias e os registros. */
function world() {
  const repo = folder();
  const copies = folder();
  const git = new FixedMock([repo], 'Ana Souza', { all: ['main'], current: 'main' });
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

const COPY = { path: '/copias/busca-t1', branch: 'verbo/busca', from: 'main' };

describe('WorkplaceService', () => {
  test('[SBWRKS-BUS-U01] a chat already in a copy, its own or one it created to iterate, keeps it', async () => {
    const { repo, records, workplace, git } = world();
    expect(await workplace.execute({ ...person(repo), worktree: COPY })).toStrictEqual({
      ok: true,
      value: { worktree: COPY, fresh: false },
    });
    records.put({
      id: 'busca-t1',
      project: repo,
      name: 'Busca',
      path: COPY.path,
      from: 'main',
      branch: 'verbo/busca',
      ports: {},
      open: null,
      prepared: false,
      created: AT,
      kind: 'task',
      chat: 'pessoa',
    });
    expect(await workplace.execute(person(repo), 'Outra')).toStrictEqual({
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
});
