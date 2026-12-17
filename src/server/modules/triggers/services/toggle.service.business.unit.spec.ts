import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { PeopleRepository } from '../../projects/repositories/people.repository';
import { PersonService } from '../../projects/services/person.service';
import { StateRepository } from '../repositories/state.repository';
import { ToggleService } from './toggle.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-triggers-toggle-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const NOW = '2026-12-01T08:30:00.000Z';
const LATER = '2026-12-02T10:15:00.000Z';

/** Um projeto, a pasta privada, o relógio e o git com o autor dado. */
function world(author: string | null = 'Ana Souza') {
  const repo = folder();
  const state = new StateRepository(new FsAdapter(folder()));
  const clock = new FixedMock(NOW);
  const people = new PeopleRepository(new FsAdapter('/'));
  const toggle = new ToggleService(
    new PersonService(new GitMock([repo], author)),
    people,
    state,
    clock,
  );
  return {
    repo,
    state,
    people,
    clock,
    toggle,
    personFile: join(repo, '.verbo/people/ana-souza.yaml'),
  };
}

const NO_PERSON = {
  ok: false,
  error: {
    code: 'no-person',
    message:
      'Configure o user.name do git neste projeto: os gatilhos ligados ficam no seu arquivo em .verbo/people/.',
  },
};

describe('ToggleService', () => {
  test('[TGTOGS-BUS-U01] turning on writes the slug in the file of the person, arms this machine and counts slots from now', async () => {
    const w = world();
    expect(await w.toggle.execute(w.repo, 'revisao', true, 'machine')).toStrictEqual({
      ok: true,
      value: 'revisao',
    });
    expect(readFileSync(w.personFile, 'utf8')).toBe(
      'version: 1\nruntimes: {}\ntriggers:\n  - revisao\n',
    );
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: NOW, runs: [] },
    });
  });

  test('[TGTOGS-BUS-U02] turning on a slug that already fires here keeps the slot it counts from', async () => {
    const w = world();
    await w.toggle.execute(w.repo, 'revisao', true, 'machine');
    w.clock.set(LATER);
    await w.toggle.execute(w.repo, 'revisao', true, 'person');
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: NOW, runs: [] },
    });
  });

  test('[TGTOGS-BUS-U03] turning off for the person takes the slug out and keeps the flag and the count, turning on again restarts it', async () => {
    const w = world();
    await w.toggle.execute(w.repo, 'revisao', true, 'machine');
    w.clock.set(LATER);
    expect(await w.toggle.execute(w.repo, 'revisao', false, 'person')).toStrictEqual({
      ok: true,
      value: 'revisao',
    });
    expect(readFileSync(w.personFile, 'utf8')).toBe('version: 1\nruntimes: {}\n');
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: NOW, runs: [] },
    });
    await w.toggle.execute(w.repo, 'revisao', true, 'machine');
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: LATER, runs: [] },
    });
  });

  test('[TGTOGS-BUS-U04] without a git user.name turning on changes nothing', async () => {
    const w = world(null);
    expect(await w.toggle.execute(w.repo, 'revisao', true, 'machine')).toStrictEqual(NO_PERSON);
    expect(existsSync(join(w.repo, '.verbo/people'))).toBe(false);
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({ ok: true, value: null });
  });

  test('[TGTOGS-BUS-U05] turning on where the person is on but this machine never was restarts the count: the missed slots never fire late', async () => {
    const w = world();
    w.people.arm(w.repo, 'ana-souza', 'revisao', true);
    w.state.handle(w.repo, 'revisao', '2026-11-20T09:00:00.000Z');
    w.clock.set(LATER);
    expect(await w.toggle.execute(w.repo, 'revisao', true, 'machine')).toStrictEqual({
      ok: true,
      value: 'revisao',
    });
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: LATER, runs: [] },
    });
    expect(w.people.armed(w.repo, 'ana-souza')).toStrictEqual({ ok: true, value: ['revisao'] });
  });

  test('[TGTOGS-BUS-U06] turning on with no state on this machine and the person on counts from now', async () => {
    const w = world();
    w.people.arm(w.repo, 'ana-souza', 'revisao', true);
    await w.toggle.execute(w.repo, 'revisao', true, 'machine');
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: NOW, runs: [] },
    });
  });

  test('[TGTOGS-BUS-U07] turning off on this machine changes only its flag: the person stays on and the count stays', async () => {
    const w = world();
    await w.toggle.execute(w.repo, 'revisao', true, 'machine');
    w.clock.set(LATER);
    expect(await w.toggle.execute(w.repo, 'revisao', false, 'machine')).toStrictEqual({
      ok: true,
      value: 'revisao',
    });
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { armed: false, handled: NOW, runs: [] },
    });
    expect(readFileSync(w.personFile, 'utf8')).toBe(
      'version: 1\nruntimes: {}\ntriggers:\n  - revisao\n',
    );
  });

  test('[TGTOGS-BUS-U08] turning off on this machine needs no git user.name', async () => {
    const w = world(null);
    w.state.arm(w.repo, 'revisao', true, NOW);
    w.clock.set(LATER);
    expect(await w.toggle.execute(w.repo, 'revisao', false, 'machine')).toStrictEqual({
      ok: true,
      value: 'revisao',
    });
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { armed: false, handled: NOW, runs: [] },
    });
    expect(existsSync(join(w.repo, '.verbo/people'))).toBe(false);
  });

  test('[TGTOGS-BUS-U09] without a git user.name turning off for the person changes nothing', async () => {
    const w = world(null);
    w.state.arm(w.repo, 'revisao', true, NOW);
    expect(await w.toggle.execute(w.repo, 'revisao', false, 'person')).toStrictEqual(NO_PERSON);
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: NOW, runs: [] },
    });
    expect(existsSync(join(w.repo, '.verbo/people'))).toBe(false);
  });
});
