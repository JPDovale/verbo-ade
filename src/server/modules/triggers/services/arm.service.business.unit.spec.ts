import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { TurnsRepository } from '../../chats/repositories/turns.repository';
import { OpenedRepository } from '../../projects/repositories/opened.repository';
import { PeopleRepository } from '../../projects/repositories/people.repository';
import { PersonService } from '../../projects/services/person.service';
import { FilesRepository } from '../repositories/files.repository';
import { StateRepository } from '../repositories/state.repository';
import { ArmService } from './arm.service';
import { ListService } from './list.service';
import { RunsService } from './runs.service';
import { ScanService } from './scan.service';
import { ToggleService } from './toggle.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-triggers-arm-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const NOW = '2026-12-01T08:30:00.000Z';
const LATER = '2026-12-02T10:15:00.000Z';

const DAILY = { name: 'Revisão diária', agent: 'vega', cron: '0 9 * * *', timezone: 'UTC' };

/** Um projeto com o gatilho `revisao`, a pasta privada, o relógio e o git com o autor dado. */
function world(author: string | null = 'Ana Souza') {
  const repo = folder();
  const secret = new FsAdapter(folder());
  const disk = new FsAdapter('/');
  const files = new FilesRepository(disk);
  files.write(repo, 'revisao', DAILY);
  const state = new StateRepository(secret);
  const people = new PeopleRepository(disk);
  const person = new PersonService(new GitMock([repo], author));
  const clock = new FixedMock(NOW);
  const runs = new RunsService(state, new TurnsRepository());
  const list = new ListService(
    new OpenedRepository(secret),
    new ScanService(files, person, people, runs),
    clock,
  );
  return {
    repo,
    state,
    clock,
    arm: new ArmService(files, new ToggleService(person, people, state, clock), list),
    personFile: join(repo, '.verbo/people/ana-souza.yaml'),
  };
}

describe('ArmService', () => {
  test('[TGARMS-BUS-U01] arming writes the slug in the file of the person and counts slots from now on', async () => {
    const w = world();
    expect(await w.arm.execute(w.repo, 'revisao', true)).toStrictEqual({
      ok: true,
      value: {
        project: w.repo,
        slug: 'revisao',
        ...DAILY,
        armed: true,
        person: true,
        next: '2026-12-01T09:00:00.000Z',
        running: false,
        runs: [],
      },
    });
    expect(readFileSync(w.personFile, 'utf8')).toBe(
      'version: 1\nruntimes: {}\ntriggers:\n  - revisao\n',
    );
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: NOW, runs: [] },
    });
  });

  test('[TGARMS-BUS-U02] arming a trigger already armed keeps the slot it counts from', async () => {
    const w = world();
    await w.arm.execute(w.repo, 'revisao', true);
    w.clock.set(LATER);
    await w.arm.execute(w.repo, 'revisao', true);
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: NOW, runs: [] },
    });
  });

  test('[TGARMS-BUS-U03] disarming takes the slug out of the file, and arming again counts from the new now', async () => {
    const w = world();
    await w.arm.execute(w.repo, 'revisao', true);
    w.clock.set(LATER);
    const disarmed = await w.arm.execute(w.repo, 'revisao', false);
    expect(disarmed.ok && disarmed.value.armed).toBe(false);
    expect(readFileSync(w.personFile, 'utf8')).toBe('version: 1\nruntimes: {}\n');
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: NOW, runs: [] },
    });
    await w.arm.execute(w.repo, 'revisao', true);
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: LATER, runs: [] },
    });
  });

  test('[TGARMS-BUS-U04] without a git user.name nothing is armed, and no file is written', async () => {
    const w = world(null);
    expect(await w.arm.execute(w.repo, 'revisao', true)).toStrictEqual({
      ok: false,
      error: {
        code: 'no-person',
        message:
          'Configure o user.name do git neste projeto: os gatilhos ligados ficam no seu arquivo em .verbo/people/.',
      },
    });
    expect(existsSync(join(w.repo, '.verbo/people'))).toBe(false);
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({ ok: true, value: null });
  });

  test('[TGARMS-BUS-U05] a trigger that does not exist is not armed', async () => {
    const w = world();
    expect(await w.arm.execute(w.repo, 'nada', true)).toStrictEqual({
      ok: false,
      error: {
        code: 'not-found',
        message: `${w.repo.slice(1)}/.verbo/triggers/nada.yaml não existe.`,
      },
    });
    expect(existsSync(join(w.repo, '.verbo/people'))).toBe(false);
  });

  test('[TGARMS-BUS-U06] disarming on this machine only turns its flag off: the person stays on', async () => {
    const w = world();
    await w.arm.execute(w.repo, 'revisao', true, 'machine');
    w.clock.set(LATER);
    const disarmed = await w.arm.execute(w.repo, 'revisao', false, 'machine');
    expect(disarmed.ok && [disarmed.value.armed, disarmed.value.person]).toStrictEqual([
      false,
      true,
    ]);
    expect(readFileSync(w.personFile, 'utf8')).toBe(
      'version: 1\nruntimes: {}\ntriggers:\n  - revisao\n',
    );
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { armed: false, handled: NOW, runs: [] },
    });
  });

  test('[TGARMS-BUS-U07] disarming for the person takes the slug out of the file and keeps the flag of this machine', async () => {
    const w = world();
    await w.arm.execute(w.repo, 'revisao', true, 'person');
    const disarmed = await w.arm.execute(w.repo, 'revisao', false, 'person');
    expect(disarmed.ok && [disarmed.value.armed, disarmed.value.person]).toStrictEqual([
      false,
      false,
    ]);
    expect(readFileSync(w.personFile, 'utf8')).toBe('version: 1\nruntimes: {}\n');
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: NOW, runs: [] },
    });
  });
});
