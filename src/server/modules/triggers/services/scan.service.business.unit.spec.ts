import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { TurnsRepository } from '../../chats/repositories/turns.repository';
import { PeopleRepository } from '../../projects/repositories/people.repository';
import { PersonService } from '../../projects/services/person.service';
import { FilesRepository } from '../repositories/files.repository';
import { StateRepository } from '../repositories/state.repository';
import { RunsService } from './runs.service';
import { ScanService } from './scan.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-triggers-scan-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Uma terça, antes das nove em UTC. */
const NOW = Date.parse('2026-12-01T08:30:00.000Z');

const DAILY = { name: 'Revisão diária', agent: 'vega', cron: '0 9 * * *', timezone: 'UTC' };
const YEARLY = { name: 'Aniversário', agent: 'vega', cron: '0 9 30 2 *', timezone: 'UTC' };

/**
 * Um projeto, a pasta privada e o git com o autor dado; `failures` diz o que não se lê no disco
 * (pela pasta do projeto).
 */
function world(
  author: string | null = 'Ana Souza',
  failures: (repo: string) => Readonly<Record<string, AppError>> = () => ({}),
) {
  const repo = folder();
  const disk = new FsAdapter('/');
  const files = new FilesRepository(disk);
  const people = new PeopleRepository(disk);
  const turns = new TurnsRepository();
  /** Uma máquina com o mesmo projeto e a mesma pessoa: a pasta privada dela e a leitura dali. */
  const machine = () => {
    const dir = folder();
    const state = new StateRepository(new FsAdapter(dir));
    const scan = new ScanService(
      new FilesRepository(new FaultyMock(disk, failures(repo))),
      new PersonService(new GitMock([repo], author)),
      people,
      new RunsService(state, turns),
    );
    return { dir, state, scan };
  };
  return { repo, files, people, turns, machine, ...machine() };
}

/** O que a leitura diz de cada gatilho: o slug, se dispara nesta máquina e se está ligado para a pessoa. */
async function gates(scan: ScanService, repo: string) {
  const scanned = await scan.execute(repo, NOW);
  return (
    scanned.ok && scanned.value.triggers.map(({ slug, armed, person }) => [slug, armed, person])
  );
}

const AT = '2026-12-01T08:00:00.000Z';

describe('ScanService', () => {
  test('[TGSCNS-BUS-U01] each trigger of the project comes with whether it is armed, the next slot and the runs', async () => {
    const w = world();
    w.files.write(w.repo, 'revisao', DAILY);
    w.people.arm(w.repo, 'ana-souza', 'revisao', true);
    w.state.arm(w.repo, 'revisao', true, AT);
    const run = {
      scheduled: '2026-11-30T09:00:00.000Z',
      at: '2026-11-30T09:00:01.000Z',
      late: false,
      manual: false,
      chat: 'c1',
    };
    w.state.record(w.repo, 'revisao', run);
    w.turns.start('c1');
    expect(await w.scan.execute(w.repo, NOW)).toStrictEqual({
      ok: true,
      value: {
        triggers: [
          {
            project: w.repo,
            slug: 'revisao',
            ...DAILY,
            armed: true,
            person: true,
            next: '2026-12-01T09:00:00.000Z',
            running: true,
            runs: [run],
          },
        ],
        invalid: [],
      },
    });
  });

  test('[TGSCNS-BUS-U02] a cron that never comes again has no next slot', async () => {
    const w = world();
    w.files.write(w.repo, 'aniversario', YEARLY);
    const scanned = await w.scan.execute(w.repo, NOW);
    expect(scanned.ok && scanned.value.triggers.map((trigger) => trigger.next)).toStrictEqual([
      null,
    ]);
  });

  test('[TGSCNS-BUS-U03] without a git user.name nothing is armed, even on for this machine', async () => {
    const w = world(null);
    w.files.write(w.repo, 'revisao', DAILY);
    w.people.arm(w.repo, 'ana-souza', 'revisao', true);
    w.state.arm(w.repo, 'revisao', true, AT);
    expect(await gates(w.scan, w.repo)).toStrictEqual([['revisao', false, false]]);
  });

  test('[TGSCNS-BUS-U04] a folder of triggers that cannot be read comes back', async () => {
    const w = world('Ana Souza', (repo) => ({
      [`${repo.slice(1)}/.verbo/triggers`]: { code: 'io-failed', message: 'sem acesso' },
    }));
    expect(await w.scan.execute(w.repo, NOW)).toStrictEqual({
      ok: false,
      error: { code: 'io-failed', message: 'sem acesso' },
    });
  });

  test('[TGSCNS-BUS-U05] a pull request trigger is read with its file and has no next slot', async () => {
    const w = world();
    const pulls = { name: 'PRs', agent: 'vega', on: 'pull-requests' as const, reviewers: ['ana'] };
    w.files.write(w.repo, 'prs', pulls);
    expect(await w.scan.execute(w.repo, NOW)).toStrictEqual({
      ok: true,
      value: {
        triggers: [
          {
            project: w.repo,
            slug: 'prs',
            ...pulls,
            armed: false,
            person: false,
            next: null,
            running: false,
            runs: [],
          },
        ],
        invalid: [],
      },
    });
  });

  test('[TGSCNS-BUS-U06] a trigger fires here only when on for the person and on this machine', async () => {
    const w = world();
    w.files.write(w.repo, 'ambos', DAILY);
    w.files.write(w.repo, 'pessoa', DAILY);
    w.files.write(w.repo, 'maquina', DAILY);
    w.files.write(w.repo, 'nenhum', DAILY);
    w.people.arm(w.repo, 'ana-souza', 'ambos', true);
    w.people.arm(w.repo, 'ana-souza', 'pessoa', true);
    w.state.arm(w.repo, 'ambos', true, AT);
    w.state.arm(w.repo, 'maquina', true, AT);
    w.state.arm(w.repo, 'nenhum', false, AT);
    expect(await gates(w.scan, w.repo)).toStrictEqual([
      ['ambos', true, true],
      ['maquina', false, false],
      ['nenhum', false, false],
      ['pessoa', false, true],
    ]);
  });

  test('[TGSCNS-BUS-U07] two machines: armed on A fires only on A; off on B leaves A; off for the person stops both; on again brings back only A', async () => {
    const w = world();
    const a = w.machine();
    const b = w.machine();
    w.files.write(w.repo, 'revisao', DAILY);
    w.people.arm(w.repo, 'ana-souza', 'revisao', true);
    a.state.arm(w.repo, 'revisao', true, AT);
    expect([await gates(a.scan, w.repo), await gates(b.scan, w.repo)]).toStrictEqual([
      [['revisao', true, true]],
      [['revisao', false, true]],
    ]);
    b.state.arm(w.repo, 'revisao', true, AT);
    expect(await gates(b.scan, w.repo)).toStrictEqual([['revisao', true, true]]);
    b.state.arm(w.repo, 'revisao', false, AT);
    expect([await gates(a.scan, w.repo), await gates(b.scan, w.repo)]).toStrictEqual([
      [['revisao', true, true]],
      [['revisao', false, true]],
    ]);
    w.people.arm(w.repo, 'ana-souza', 'revisao', false);
    expect([await gates(a.scan, w.repo), await gates(b.scan, w.repo)]).toStrictEqual([
      [['revisao', false, false]],
      [['revisao', false, false]],
    ]);
    w.people.arm(w.repo, 'ana-souza', 'revisao', true);
    expect([await gates(a.scan, w.repo), await gates(b.scan, w.repo)]).toStrictEqual([
      [['revisao', true, true]],
      [['revisao', false, true]],
    ]);
  });

  test('[TGSCNS-BUS-U08] an entry migrated from version 1 for a trigger the person never armed does not fire', async () => {
    const w = world();
    w.files.write(w.repo, 'revisao', DAILY);
    writeFileSync(
      join(w.dir, 'triggers.json'),
      JSON.stringify({
        version: 1,
        triggers: { [`revisao@${w.repo}`]: { handled: AT, runs: [] } },
      }),
    );
    expect(await gates(w.scan, w.repo)).toStrictEqual([['revisao', false, false]]);
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: AT, runs: [] },
    });
  });
});
