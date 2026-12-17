import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { TurnsRepository } from '../../chats/repositories/turns.repository';
import { OpenedRepository } from '../../projects/repositories/opened.repository';
import { PeopleRepository } from '../../projects/repositories/people.repository';
import { PersonService } from '../../projects/services/person.service';
import { FilesRepository } from '../repositories/files.repository';
import { StateRepository } from '../repositories/state.repository';
import { ListService } from './list.service';
import { RunsService } from './runs.service';
import { ScanService } from './scan.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-triggers-list-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Uma terça, antes das nove em UTC. */
const NOW = '2026-12-01T08:30:00.000Z';

const DAILY = { name: 'Revisão diária', agent: 'vega', cron: '0 9 * * *', timezone: 'UTC' };
const PAULISTA = {
  name: 'Bom dia',
  agent: 'vega',
  cron: '0 9 * * *',
  timezone: 'America/Sao_Paulo',
};

/**
 * Dois projetos abertos (a loja e o blog), os gatilhos deles no disco, a pasta privada e o git com o
 * autor dado; `failures` diz o que não se lê no disco (pela pasta da loja).
 */
function world(
  author: string | null = 'Ana Souza',
  failures: (loja: string) => Readonly<Record<string, AppError>> = () => ({}),
) {
  const loja = folder();
  const blog = folder();
  const secret = new FsAdapter(folder());
  const disk = new FsAdapter('/');
  const reading = new FaultyMock(disk, failures(loja));
  const opened = new OpenedRepository(secret);
  opened.add(loja);
  opened.add(blog);
  const files = new FilesRepository(disk);
  const state = new StateRepository(secret);
  const people = new PeopleRepository(disk);
  const turns = new TurnsRepository();
  const scan = new ScanService(
    new FilesRepository(reading),
    new PersonService(new GitMock([loja, blog], author)),
    people,
    new RunsService(state, turns),
  );
  const list = new ListService(opened, scan, new FixedMock(NOW));
  return { loja, blog, files, state, people, turns, list };
}

describe('ListService', () => {
  test('[TGLSTS-BUS-U01] lists the triggers of the project with the next slot in their timezone', async () => {
    const w = world();
    w.files.write(w.loja, 'revisao', DAILY);
    w.files.write(w.loja, 'bom-dia', PAULISTA);
    expect(await w.list.execute(w.loja)).toStrictEqual({
      ok: true,
      value: {
        triggers: [
          {
            project: w.loja,
            slug: 'bom-dia',
            ...PAULISTA,
            armed: false,
            person: false,
            next: '2026-12-01T12:00:00.000Z',
            running: false,
            runs: [],
          },
          {
            project: w.loja,
            slug: 'revisao',
            ...DAILY,
            armed: false,
            person: false,
            next: '2026-12-01T09:00:00.000Z',
            running: false,
            runs: [],
          },
        ],
        invalid: [],
      },
    });
  });

  test('[TGLSTS-BUS-U02] a trigger is armed for the person named by the git author', async () => {
    const w = world();
    w.files.write(w.loja, 'revisao', DAILY);
    w.files.write(w.loja, 'bom-dia', PAULISTA);
    w.people.arm(w.loja, 'ana-souza', 'revisao', true);
    w.people.arm(w.loja, 'bruno', 'bom-dia', true);
    w.state.arm(w.loja, 'revisao', true, '2026-12-01T08:00:00.000Z');
    w.state.arm(w.loja, 'bom-dia', true, '2026-12-01T08:00:00.000Z');
    const listed = await w.list.execute(w.loja);
    expect(
      listed.ok && listed.value.triggers.map((trigger) => [trigger.slug, trigger.armed]),
    ).toStrictEqual([
      ['bom-dia', false],
      ['revisao', true],
    ]);
  });

  test('[TGLSTS-BUS-U03] without a git user.name nothing is armed', async () => {
    const w = world(null);
    w.files.write(w.loja, 'revisao', DAILY);
    w.people.arm(w.loja, 'ana-souza', 'revisao', true);
    const listed = await w.list.execute(w.loja);
    expect(listed.ok && listed.value.triggers.map((trigger) => trigger.armed)).toStrictEqual([
      false,
    ]);
  });

  test('[TGLSTS-BUS-U04] the runs come from this machine, and the trigger runs while the chat of the last one does', async () => {
    const w = world();
    w.files.write(w.loja, 'revisao', DAILY);
    const run = {
      scheduled: '2026-11-30T09:00:00.000Z',
      at: '2026-11-30T09:00:01.000Z',
      late: false,
      manual: false,
      chat: '2026-11-30-t1',
    };
    w.state.record(w.loja, 'revisao', run);
    w.turns.start('2026-11-30-t1');
    const listed = await w.list.execute(w.loja);
    expect(
      listed.ok && listed.value.triggers.map((trigger) => [trigger.running, trigger.runs]),
    ).toStrictEqual([[true, [run]]]);
    w.turns.finish('2026-11-30-t1');
    const after = await w.list.execute(w.loja);
    expect(after.ok && after.value.triggers.map((trigger) => trigger.running)).toStrictEqual([
      false,
    ]);
  });

  test('[TGLSTS-BUS-U05] without a project, it lists the triggers of every opened project, with their findings', async () => {
    const w = world();
    w.files.write(w.loja, 'revisao', DAILY);
    w.files.write(w.blog, 'bom-dia', PAULISTA);
    w.files.write(w.blog, 'quebrado', { ...DAILY, timezone: 'Lua/Base' });
    const listed = await w.list.execute();
    expect(
      listed.ok && listed.value.triggers.map((trigger) => [trigger.project, trigger.slug]),
    ).toStrictEqual([
      [w.loja, 'revisao'],
      [w.blog, 'bom-dia'],
    ]);
    expect(listed.ok && listed.value.invalid).toStrictEqual([
      {
        project: w.blog,
        path: '.verbo/triggers/quebrado.yaml',
        message:
          '.verbo/triggers/quebrado.yaml: timezone: Use um fuso da IANA, como America/Sao_Paulo.',
      },
    ]);
  });

  test('[TGLSTS-BUS-U06] a project that cannot be read becomes a finding and does not hide the others', async () => {
    const w = world('Ana Souza', (loja) => ({
      [`${loja.slice(1)}/.verbo/triggers`]: { code: 'io-failed', message: 'sem acesso' },
    }));
    w.files.write(w.loja, 'revisao', DAILY);
    w.files.write(w.blog, 'bom-dia', PAULISTA);
    const listed = await w.list.execute();
    expect(listed.ok && listed.value.triggers.map((trigger) => trigger.slug)).toStrictEqual([
      'bom-dia',
    ]);
    expect(listed.ok && listed.value.invalid).toStrictEqual([
      { project: w.loja, path: '.verbo/triggers', message: 'sem acesso' },
    ]);
  });
});
