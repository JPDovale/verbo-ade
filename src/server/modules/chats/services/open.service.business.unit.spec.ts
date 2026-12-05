import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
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
import { AssignService } from '../../sandboxes/services/assign.service';
import { CheckoutService } from '../../sandboxes/services/checkout.service';
import { PickService } from '../../sandboxes/services/pick.service';
import { LinksRepository } from '../repositories/links.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { CreateService } from './create.service';
import { LineupService } from './lineup.service';
import { OpenService } from './open.service';
import { SeatService } from './seat.service';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { RuntimeService } from '../../connections/services/runtime.service';

const CODEX = {
  provider: 'codex' as const,
  model: 'gpt-5.5',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};
const AT = '2026-11-28T10:00:00.000Z';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-open-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function world() {
  const repo = folder();
  const config = folder();
  const secret = folder();
  const copies = folder();
  const clock = new FixedMock(AT);
  const git = new GitMock([repo]);
  const mine = new MineService(new PersonService(git), new PeopleRepository(new FsAdapter('/')));
  const registry = new RegistryRepository(new FsAdapter(secret));
  registry.add({ id: 'codex-casa', provider: 'codex', label: 'Casa', auth: 'subscription' });
  const lineup = new LineupService(
    new PlansRepository(new FsAdapter(config), new FsAdapter('/')),
    registry,
    new CastService(new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')), mine),
    new SeatService(new BindingsRepository(new FsAdapter(secret)), registry, mine),
  );
  const records = new RecordsRepository(new FsAdapter(secret));
  const assign = new AssignService(
    git,
    new BranchesService(git, new ManifestsRepository(new FsAdapter('/'))),
    new CheckoutService(git, new FsAdapter(copies), clock),
    records,
  );
  const create = new CreateService(
    new TranscriptsRepository(new FsAdapter(config)),
    new LinksRepository(new FsAdapter(secret)),
    clock,
    lineup,
  );
  const open = new OpenService(
    lineup,
    new PickService(records, git, assign),
    create,
    new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
  );
  return { repo, config, copies, git, open };
}

const CHAT = { id: '2026-11-28-t1', title: '', runtime: CODEX, createdAt: AT };

describe('OpenService', () => {
  test('[CHOPEN-BUS-U01] without a worktree, the chat works in the project and none is born', async () => {
    const { repo, git, open } = world();
    const opening = { connection: 'codex-casa', runtime: CODEX, project: repo };
    expect(await open.execute(opening)).toStrictEqual({
      ok: true,
      value: { ...CHAT, project: repo },
    });
    expect(git.worktrees).toStrictEqual([]);
  });

  test('[CHOPEN-BUS-U02] with a new worktree, it is born first and stays in the chat', async () => {
    const { repo, copies, open } = world();
    const worktree = { kind: 'new', name: 'Busca' } as const;
    const opening = { connection: 'codex-casa', runtime: CODEX, project: repo, worktree };
    expect(await open.execute(opening)).toStrictEqual({
      ok: true,
      value: {
        ...CHAT,
        id: '2026-11-28-t2',
        worktree: { path: join(copies, 'busca-t1'), branch: 'verbo/busca', from: 'main' },
        project: repo,
      },
    });
  });

  test('[CHOPEN-BUS-U03] outside a project, with an unknown account or a gone worktree, nothing is created', async () => {
    const { repo, config, git, open } = world();
    const worktree = { kind: 'new', name: 'Busca' } as const;
    expect(
      await open.execute({ connection: 'codex-casa', runtime: CODEX, worktree }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'no-project', message: 'Só um chat de um projeto trabalha numa worktree.' },
    });
    expect(
      await open.execute({ connection: 'sumiu', runtime: CODEX, project: repo, worktree }),
    ).toStrictEqual({ ok: false, error: { code: 'not-found', message: 'Não há conta "sumiu".' } });
    const gone = { kind: 'existing', id: 'sumiu' } as const;
    expect(
      await open.execute({
        connection: 'codex-casa',
        runtime: CODEX,
        project: repo,
        worktree: gone,
      }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'unknown-worktree', message: 'Essa worktree não existe mais no projeto.' },
    });
    expect(git.worktrees).toStrictEqual([]);
    expect(existsSync(join(config, 'chats'))).toBe(false);
  });
});
