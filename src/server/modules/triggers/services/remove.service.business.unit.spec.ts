import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { PeopleRepository } from '../../projects/repositories/people.repository';
import { PersonService } from '../../projects/services/person.service';
import { FilesRepository } from '../repositories/files.repository';
import { StateRepository } from '../repositories/state.repository';
import { RemoveService } from './remove.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-triggers-remove-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const DAILY = { name: 'Revisão diária', agent: 'vega', cron: '0 9 * * *', timezone: 'UTC' };

/** Um projeto com os gatilhos `revisao` e `varredura` (com estado), e o git com o autor dado. */
function world(author: string | null = 'Ana Souza') {
  const repo = folder();
  const disk = new FsAdapter('/');
  const files = new FilesRepository(disk);
  files.write(repo, 'revisao', DAILY);
  files.write(repo, 'varredura', { ...DAILY, name: 'Varredura' });
  const state = new StateRepository(new FsAdapter(folder()));
  state.arm(repo, 'revisao', true, '2026-12-01T09:00:00.000Z');
  state.arm(repo, 'varredura', true, '2026-12-01T09:00:00.000Z');
  const people = new PeopleRepository(disk);
  return {
    repo,
    files,
    state,
    people,
    remove: new RemoveService(files, new PersonService(new GitMock([repo], author)), people, state),
  };
}

describe('RemoveService', () => {
  test('[TGREMS-BUS-U01] removing takes the file away, disarms it for the person and forgets its state with the flag of this machine', async () => {
    const w = world();
    w.people.arm(w.repo, 'ana-souza', 'revisao', true);
    w.people.arm(w.repo, 'ana-souza', 'varredura', true);
    expect(await w.remove.execute(w.repo, 'revisao')).toStrictEqual({ ok: true, value: 'revisao' });
    expect(existsSync(join(w.repo, '.verbo/triggers/revisao.yaml'))).toBe(false);
    expect(w.people.armed(w.repo, 'ana-souza')).toStrictEqual({ ok: true, value: ['varredura'] });
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({ ok: true, value: null });
    expect(w.state.read(w.repo, 'varredura')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: '2026-12-01T09:00:00.000Z', runs: [] },
    });
  });

  test('[TGREMS-BUS-U02] a person who never armed a trigger does not get a file', async () => {
    const w = world();
    expect(await w.remove.execute(w.repo, 'revisao')).toStrictEqual({ ok: true, value: 'revisao' });
    expect(existsSync(join(w.repo, '.verbo/people'))).toBe(false);
  });

  test('[TGREMS-BUS-U03] the file of another person stays as it was', async () => {
    const w = world();
    w.people.arm(w.repo, 'bruno', 'revisao', true);
    await w.remove.execute(w.repo, 'revisao');
    expect(w.people.armed(w.repo, 'bruno')).toStrictEqual({ ok: true, value: ['revisao'] });
  });

  test('[TGREMS-BUS-U04] without a git user.name the trigger is still removed and forgotten', async () => {
    const w = world(null);
    expect(await w.remove.execute(w.repo, 'revisao')).toStrictEqual({ ok: true, value: 'revisao' });
    expect(w.files.read(w.repo, 'revisao')).toStrictEqual({
      ok: false,
      error: {
        code: 'not-found',
        message: `${w.repo.slice(1)}/.verbo/triggers/revisao.yaml não existe.`,
      },
    });
    expect(w.state.read(w.repo, 'revisao')).toStrictEqual({ ok: true, value: null });
  });

  test('[TGREMS-BUS-U05] a slug that is not kebab-case removes nothing', async () => {
    const w = world();
    expect(await w.remove.execute(w.repo, '../people')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-trigger',
        message: '(raiz): Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
    expect(w.files.list(w.repo)).toStrictEqual({
      ok: true,
      value: {
        triggers: [
          { slug: 'revisao', ...DAILY },
          { slug: 'varredura', ...DAILY, name: 'Varredura' },
        ],
        invalid: [],
      },
    });
  });
});
