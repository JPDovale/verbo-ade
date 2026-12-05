import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Runtime } from '../../../../shared/schemas/agent.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { PeopleRepository } from '../repositories/people.repository';
import { MineService } from './mine.service';
import { PersonService } from './person.service';

const roots: string[] = [];

function project(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-mine-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const CODEX: Runtime = {
  provider: 'codex',
  model: 'gpt-5.5',
  reasoningEffort: 'high',
  approvalPolicy: 'never',
  sandbox: 'workspace-write',
};

describe('MineService', () => {
  test('[PJMINS-BUS-U01] the runtimes and the accounts of the person come from their file in .verbo/people', async () => {
    const dir = project();
    const people = new PeopleRepository(new FsAdapter('/'));
    people.choose(dir, 'ana-souza', 'vega', CODEX);
    people.pick(dir, 'ana-souza', 'vega', 'codex-obra');
    expect(
      await new MineService(new PersonService(new FixedMock([], 'Ana Souza')), people).execute(dir),
    ).toStrictEqual({
      ok: true,
      value: { person: 'ana-souza', runtimes: { vega: CODEX }, accounts: { vega: 'codex-obra' } },
    });
  });

  test('[PJMINS-BUS-U02] without a git user.name, there is no person and no runtime of their own', async () => {
    const dir = project();
    const people = new PeopleRepository(new FsAdapter('/'));
    people.choose(dir, 'ana-souza', 'vega', CODEX);
    expect(
      await new MineService(new PersonService(new FixedMock([], null)), people).execute(dir),
    ).toStrictEqual({ ok: true, value: { person: null, runtimes: {}, accounts: {} } });
  });
});
