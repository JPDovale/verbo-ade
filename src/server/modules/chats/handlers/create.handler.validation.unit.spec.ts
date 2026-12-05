import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LineupService } from '../services/lineup.service';
import { SeatService } from '../services/seat.service';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { PlansRepository } from '../../rooms/repositories/plans.repository';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { LinksRepository } from '../repositories/links.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { TurnsRepository } from '../repositories/turns.repository';
import { CreateService } from '../services/create.service';
import { CreateHandler } from './create.handler';
import { RecordsRepository } from '../../sandboxes/repositories/records.repository';
import { AssignService } from '../../sandboxes/services/assign.service';
import { CheckoutService } from '../../sandboxes/services/checkout.service';
import { PickService } from '../../sandboxes/services/pick.service';
import { BranchesService } from '../../projects/services/branches.service';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { OpenService } from '../services/open.service';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { PeopleRepository } from '../../projects/repositories/people.repository';
import { CastService } from '../../projects/services/cast.service';
import { MineService } from '../../projects/services/mine.service';
import { PersonService } from '../../projects/services/person.service';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { RuntimeService } from '../../connections/services/runtime.service';

const CODEX = {
  provider: 'codex' as const,
  model: 'gpt-5.5',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-create-validation-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const CHAT = {
  id: 'c1',
  title: 'Oi',
  runtime: CODEX,
  createdAt: '2026-11-26T12:00:00.000Z',
};

/** Uma pasta de configuração com o chat `c1` e uma privada com a conta `codex-trabalho`, ligada a ele. */
function world(): {
  config: string;
  secret: string;
  registry: RegistryRepository;
  transcripts: TranscriptsRepository;
  links: LinksRepository;
  turns: TurnsRepository;
} {
  const config = root();
  const secret = root();
  const registry = new RegistryRepository(new FsAdapter(secret));
  registry.add({
    id: 'codex-trabalho',
    provider: 'codex',
    label: 'Trabalho',
    auth: 'subscription',
  });
  const transcripts = new TranscriptsRepository(new FsAdapter(config));
  transcripts.save(CHAT);
  const links = new LinksRepository(new FsAdapter(secret));
  links.link('c1', 'codex-trabalho');
  return { config, secret, registry, transcripts, links, turns: new TurnsRepository() };
}

function handler(w: ReturnType<typeof world>): CreateHandler {
  const clock = new FixedMock('2026-11-27T09:00:00.000Z');
  const git = new GitMock([]);
  const mine = new MineService(new PersonService(git), new PeopleRepository(new FsAdapter('/')));
  const lineup = new LineupService(
    new PlansRepository(new FsAdapter(w.config), new FsAdapter('/')),
    w.registry,
    new CastService(new DefinitionsRepository(new FsAdapter(w.config), new FsAdapter('/')), mine),
    new SeatService(new BindingsRepository(new FsAdapter(w.secret)), w.registry, mine),
  );
  const records = new RecordsRepository(new FsAdapter(w.secret));
  const assign = new AssignService(
    git,
    new BranchesService(git, new ManifestsRepository(new FsAdapter('/'))),
    new CheckoutService(git, new FsAdapter(w.config), clock),
    records,
  );
  const create = new CreateService(w.transcripts, w.links, clock, lineup);
  return new CreateHandler(
    new OpenService(
      lineup,
      new PickService(records, git, assign),
      create,
      new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
    ),
  );
}

describe('CreateHandler (validation)', () => {
  test('[CHCREH-VAL-U01] refuses an input without the account and the runtime', async () => {
    expect(await dispatch(handler(world()), {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message:
          'connection: Invalid input: expected string, received undefined; runtime: Invalid input: expected object, received undefined',
      },
    });
  });

  test('[CHCREH-VAL-U02] refuses a permission the provider does not accept', async () => {
    const runtime = { ...CODEX, sandbox: 'everything' };
    expect(
      await dispatch(handler(world()), { connection: 'codex-trabalho', runtime }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'runtime-invalid',
        message: 'sandbox no Codex é um de: read-only, workspace-write, danger-full-access.',
      },
    });
  });

  test('[CHCREH-VAL-U03] refuses a worktree that is neither an existing one nor a new one', async () => {
    const input = { connection: 'codex-trabalho', runtime: CODEX, worktree: { kind: 'other' } };
    expect(await dispatch(handler(world()), input)).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: "worktree.kind: Invalid discriminator value. Expected 'existing' | 'new'",
      },
    });
  });
});
