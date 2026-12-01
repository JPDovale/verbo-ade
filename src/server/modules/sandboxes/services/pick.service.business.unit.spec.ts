import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { FixedMock, type FixedBranches } from '../../../shared/providers/git/mocks/fixed.mock';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { BranchesService } from '../../projects/services/branches.service';
import { RecordsRepository } from '../repositories/records.repository';
import { AssignService } from './assign.service';
import { CheckoutService } from './checkout.service';
import { PickService } from './pick.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-pick-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function record(project: string, id: string, extra: Partial<SandboxRecord> = {}): SandboxRecord {
  return {
    id,
    project,
    name: id,
    path: `${project}/copias/${id}`,
    from: 'main',
    branch: 'verbo/velha',
    ports: {},
    open: null,
    prepared: false,
    created: '2026-11-28T10:00:00.000Z',
    ...extra,
  };
}

function world(
  known: FixedBranches = { all: ['main'], current: 'main' },
  failures: Readonly<Record<string, { code: string; message: string }>> = {},
) {
  const repo = folder();
  const copies = folder();
  const git = new FixedMock([repo], 'Ana Souza', known);
  const records = new RecordsRepository(new FaultyMock(new FsAdapter(folder()), failures));
  const assign = new AssignService(
    git,
    new BranchesService(git, new ManifestsRepository(new FsAdapter('/'))),
    new CheckoutService(git, new FsAdapter(copies), new FixedClock('2026-11-28T10:00:00.000Z')),
    records,
  );
  return { repo, copies, records, pick: new PickService(records, git, assign) };
}

describe('PickService', () => {
  test('[SBPICK-BUS-U01] a new worktree is a copy on a branch of its own, named after the first line of the message', async () => {
    const { repo, copies, pick } = world();
    const choice = { kind: 'new', name: '\n  Tela de login  \ncom detalhes' } as const;
    expect(await pick.execute(repo, choice)).toStrictEqual({
      ok: true,
      value: {
        path: join(copies, 'tela-de-login-t1'),
        branch: 'verbo/tela-de-login',
        from: 'main',
      },
    });
  });

  test('[SBPICK-BUS-U02] a message without text still names the new worktree', async () => {
    const { repo, copies, pick } = world();
    expect(await pick.execute(repo, { kind: 'new', name: '  ' })).toStrictEqual({
      ok: true,
      value: { path: join(copies, 'chat-t1'), branch: 'verbo/chat', from: 'main' },
    });
  });

  test('[SBPICK-BUS-U03] an existing worktree is used on the branch its folder is on now', async () => {
    const { repo, records, pick } = world({ all: ['main'], current: 'verbo/nova' });
    records.put(record(repo, 'busca'));
    expect(await pick.execute(repo, { kind: 'existing', id: 'busca' })).toStrictEqual({
      ok: true,
      value: { path: `${repo}/copias/busca`, branch: 'verbo/nova', from: 'main' },
    });
  });

  test('[SBPICK-BUS-U04] the folder of the project, a slot of the tests, another project or a gone one are refused', async () => {
    const { repo, records, pick } = world();
    records.put(record(repo, 'raiz', { path: repo }));
    records.put(record(repo, 'vaga', { kind: 'slot' }));
    records.put(record('/outro', 'alheio'));
    const unknown = {
      ok: false,
      error: { code: 'unknown-worktree', message: 'Essa worktree não existe mais no projeto.' },
    };
    expect(await pick.execute(repo, { kind: 'existing', id: 'raiz' })).toStrictEqual(unknown);
    expect(await pick.execute(repo, { kind: 'existing', id: 'vaga' })).toStrictEqual(unknown);
    expect(await pick.execute(repo, { kind: 'existing', id: 'alheio' })).toStrictEqual(unknown);
    expect(await pick.execute(repo, { kind: 'existing', id: 'sumiu' })).toStrictEqual(unknown);
  });

  test('[SBPICK-BUS-U05] a worktree with a detached HEAD is refused, and failures come back', async () => {
    const detached = world({ all: ['main'], current: null });
    detached.records.put(record(detached.repo, 'solto'));
    expect(
      await detached.pick.execute(detached.repo, { kind: 'existing', id: 'solto' }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'detached-worktree',
        message:
          'A worktree está com o HEAD solto: coloque a pasta numa branch para trabalhar nela.',
      },
    });
    const broken = world(undefined, {
      'sandboxes.yaml': { code: 'io-failed', message: 'disco cheio' },
    });
    expect(await broken.pick.execute(broken.repo, { kind: 'existing', id: 'x' })).toStrictEqual({
      ok: false,
      error: { code: 'io-failed', message: 'disco cheio' },
    });
    const gone = world();
    gone.records.put(record(gone.repo, 'fora', { path: '/nao/e/repo' }));
    expect(await gone.pick.execute(gone.repo, { kind: 'existing', id: 'fora' })).toStrictEqual({
      ok: false,
      error: { code: 'not-a-repository', message: '/nao/e/repo não está num repositório git.' },
    });
  });
});
