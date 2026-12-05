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
  const toggle = new ToggleService(
    new PersonService(new GitMock([repo], author)),
    new PeopleRepository(new FsAdapter('/')),
    state,
    clock,
  );
  return { repo, state, clock, toggle, personFile: join(repo, '.verbo/people/ana-souza.yaml') };
}

describe('ToggleService', () => {
  test('[TGTOGS-BUS-U01] turning on writes the slug in the file of the person and counts slots from now', async () => {
    const w = world();
    expect(await w.toggle.execute(w.repo, 'revisao', true)).toStrictEqual({
      ok: true,
      value: 'revisao',
    });
    expect(readFileSync(w.personFile, 'utf8')).toBe(
      'version: 1\nruntimes: {}\ntriggers:\n  - revisao\n',
    );
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { handled: NOW, runs: [] },
    });
  });

  test('[TGTOGS-BUS-U02] turning on a slug already on keeps the slot it counts from', async () => {
    const w = world();
    await w.toggle.execute(w.repo, 'revisao', true);
    w.clock.set(LATER);
    await w.toggle.execute(w.repo, 'revisao', true);
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { handled: NOW, runs: [] },
    });
  });

  test('[TGTOGS-BUS-U03] turning off takes the slug out and keeps the count, turning on again restarts it', async () => {
    const w = world();
    await w.toggle.execute(w.repo, 'revisao', true);
    w.clock.set(LATER);
    expect(await w.toggle.execute(w.repo, 'revisao', false)).toStrictEqual({
      ok: true,
      value: 'revisao',
    });
    expect(readFileSync(w.personFile, 'utf8')).toBe('version: 1\nruntimes: {}\n');
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { handled: NOW, runs: [] },
    });
    await w.toggle.execute(w.repo, 'revisao', true);
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({
      ok: true,
      value: { handled: LATER, runs: [] },
    });
  });

  test('[TGTOGS-BUS-U04] without a git user.name nothing changes', async () => {
    const w = world(null);
    expect(await w.toggle.execute(w.repo, 'revisao', true)).toStrictEqual({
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
});
