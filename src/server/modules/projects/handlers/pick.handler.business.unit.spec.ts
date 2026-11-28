import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';

import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { PeopleRepository } from '../repositories/people.repository';
import { CastService } from '../services/cast.service';
import { MineService } from '../services/mine.service';
import { PersonService } from '../services/person.service';
import { PickService } from '../services/pick.service';
import { MineHandler } from './mine.handler';
import { PickHandler } from './pick.handler';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-pick-handler-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um repositório com o agente vega (Claude Code) na `.verbo`, duas contas do Claude Code e os handlers. */
function world() {
  const repo = folder();
  mkdirSync(join(repo, '.verbo/agents/vega'), { recursive: true });
  writeFileSync(
    join(repo, '.verbo/agents/vega/agent.md'),
    '---\nname: Vega\nruntime:\n  provider: claude-code\n  model: sonnet\n  effort: low\n  permissionMode: plan\n---\nRevise.',
  );
  const disk = new FsAdapter('/');
  const registry = new RegistryRepository(new FsAdapter(folder()));
  registry.add({ id: 'claude-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' });
  registry.add({ id: 'claude-obra', provider: 'claude-code', label: 'Obra', auth: 'subscription' });
  const person = new PersonService(new FixedMock([repo], 'Ana Souza'));
  const people = new PeopleRepository(disk);
  const mine = new MineService(person, people);
  const cast = new CastService(new DefinitionsRepository(new FsAdapter(folder()), disk), mine);
  return {
    repo,
    mine: new MineHandler(mine),
    pick: new PickHandler(new PickService(person, people, cast, registry)),
  };
}

describe('PickHandler', () => {
  test('[PJPICH-BUS-U01] picks the account of the agent for the person, and undoes it', async () => {
    const w = world();
    expect(
      await dispatch(w.pick, { path: w.repo, agent: 'vega', connection: 'claude-obra' }),
    ).toStrictEqual({
      ok: true,
      value: { accounts: { vega: 'claude-obra' } },
    });
    expect(await dispatch(w.mine, { path: w.repo })).toStrictEqual({
      ok: true,
      value: { person: 'ana-souza', runtimes: {}, accounts: { vega: 'claude-obra' } },
    });
    expect(await dispatch(w.pick, { path: w.repo, agent: 'vega', connection: null })).toStrictEqual(
      {
        ok: true,
        value: { accounts: {} },
      },
    );
  });
});
