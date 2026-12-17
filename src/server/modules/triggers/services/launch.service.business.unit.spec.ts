import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Connection } from '../../../../shared/schemas/connection.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { LinksRepository } from '../../chats/repositories/links.repository';
import { TranscriptsRepository } from '../../chats/repositories/transcripts.repository';
import { TurnsRepository } from '../../chats/repositories/turns.repository';
import { CreateService } from '../../chats/services/create.service';
import { LineupService } from '../../chats/services/lineup.service';
import { SeatService } from '../../chats/services/seat.service';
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
import { StateRepository } from '../repositories/state.repository';
import { LaunchService } from './launch.service';
import { RunsService } from './runs.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-triggers-launch-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const NOW = '2026-12-01T09:00:30.000Z';

const CLAUDE = {
  provider: 'claude-code' as const,
  model: 'claude-opus-5-5',
  effort: 'high' as const,
  permissionMode: 'acceptEdits' as const,
  allowedTools: [],
  disallowedTools: [],
};

/** O agente `vega` do projeto, do Claude Code. */
const VEGA = { slug: 'vega', name: 'Vega', description: '', runtime: CLAUDE, systemPrompt: '' };

const DAILY = { name: 'Revisão diária', agent: 'vega', cron: '0 9 * * *', timezone: 'UTC' };

/** O disparo manual de agora, ainda sem chat. */
const RUN = { scheduled: NOW, at: NOW, late: false, manual: true };

/** A conta do Claude Code dos chats. */
const CASA: Connection = {
  id: 'claude-casa',
  provider: 'claude-code',
  label: 'Casa',
  auth: 'subscription',
};

/**
 * Um projeto (um repositório na main) com o agente vega, a pasta das cópias, a pasta privada e as
 * contas dadas.
 */
function world(accounts: readonly Connection[] = [CASA]) {
  const repo = folder();
  const config = folder();
  const secret = folder();
  const copies = folder();
  const disk = new FsAdapter('/');
  const registry = new RegistryRepository(new FsAdapter(secret));
  accounts.forEach((account) => registry.add(account));
  const definitions = new DefinitionsRepository(new FsAdapter(config), disk);
  definitions.write(VEGA, repo);
  const mine = new MineService(new PersonService(new GitMock([])), new PeopleRepository(disk));
  const lineup = new LineupService(
    new PlansRepository(new FsAdapter(config), disk),
    registry,
    new CastService(definitions, mine),
    new SeatService(new BindingsRepository(new FsAdapter(secret)), registry, mine),
  );
  const transcripts = new TranscriptsRepository(new FsAdapter(config));
  const links = new LinksRepository(new FsAdapter(secret));
  const git = new GitMock([repo]);
  const assign = new AssignService(
    git,
    new BranchesService(git, new ManifestsRepository(disk)),
    new CheckoutService(git, new FsAdapter(copies), new FixedMock(NOW)),
    new RecordsRepository(new FsAdapter(secret)),
  );
  const state = new StateRepository(new FsAdapter(secret));
  const turns = new TurnsRepository();
  const launch = new LaunchService(
    new RunsService(state, turns),
    assign,
    new CreateService(transcripts, links, new FixedMock(NOW), lineup),
    state,
  );
  const start = { project: repo, slug: 'revisao', file: DAILY, run: RUN };
  return { repo, copies, git, transcripts, links, state, turns, launch, start };
}

describe('LaunchService', () => {
  test('[TGLNCS-BUS-U01] opens a chat of the agent in a new copy of the base and records the run', async () => {
    const w = world();
    const worktree = {
      path: join(w.copies, 'revisao-diaria-t1'),
      branch: 'verbo/revisao-diaria',
      from: 'main',
    };
    const run = { ...RUN, chat: '2026-12-01-t1' };
    expect(await w.launch.execute(w.start)).toStrictEqual({ ok: true, value: run });
    expect(w.git.syncs).toStrictEqual([{ folder: w.repo, base: 'main' }]);
    expect(w.transcripts.read('2026-12-01-t1')).toStrictEqual({
      ok: true,
      value: {
        id: '2026-12-01-t1',
        title: '',
        runtime: CLAUDE,
        createdAt: NOW,
        subject: { kind: 'agent', slug: 'vega' },
        worktree,
        project: w.repo,
      },
    });
    expect(w.links.find('2026-12-01-t1')).toStrictEqual({ ok: true, value: 'claude-casa' });
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { armed: false, handled: NOW, runs: [run] },
    });
  });

  test('[TGLNCS-BUS-U02] while the previous run is still running, nothing opens and the skip is recorded', async () => {
    const w = world();
    await w.launch.execute(w.start);
    w.turns.start('2026-12-01-t1');
    expect(await w.launch.execute(w.start)).toStrictEqual({
      ok: false,
      error: { code: 'not-fired', message: 'A execução anterior ainda está rodando.' },
    });
    expect(w.git.syncs.length).toBe(1);
    const state = w.state.read(w.repo, 'revisao');
    expect(state.ok && state.value?.runs[0]).toStrictEqual({
      ...RUN,
      chat: null,
      error: 'A execução anterior ainda está rodando.',
    });
  });

  test('[TGLNCS-BUS-U03] a copy that cannot be made is a run that did not start, with no chat', async () => {
    const w = world();
    w.git.syncError = { code: 'git-failed', message: 'sem rede' };
    expect(await w.launch.execute(w.start)).toStrictEqual({
      ok: false,
      error: { code: 'not-fired', message: 'A cópia de trabalho não foi criada: sem rede' },
    });
    expect(w.transcripts.read('2026-12-01-t1').ok).toBe(false);
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: {
        armed: false,
        handled: NOW,
        runs: [{ ...RUN, chat: null, error: 'A cópia de trabalho não foi criada: sem rede' }],
      },
    });
  });

  test('[TGLNCS-BUS-U04] a chat that cannot be created is a run that did not start', async () => {
    const w = world([]);
    const refused =
      'Nenhuma conta do claude-code para conversar com Vega: conecte uma nas configurações.';
    expect(await w.launch.execute(w.start)).toStrictEqual({
      ok: false,
      error: { code: 'not-fired', message: refused },
    });
    const state = w.state.read(w.repo, 'revisao');
    expect(state.ok && state.value?.runs[0]?.error).toBe(refused);
  });

  test('[TGLNCS-BUS-U05] a run by hand of a trigger off on this machine is recorded, and the machine stays off', async () => {
    const w = world();
    w.state.arm(w.repo, 'revisao', false, '2026-11-30T09:00:00.000Z');
    const run = { ...RUN, chat: '2026-12-01-t1' };
    expect(await w.launch.execute(w.start)).toStrictEqual({ ok: true, value: run });
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { armed: false, handled: '2026-11-30T09:00:00.000Z', runs: [run] },
    });
  });
});
