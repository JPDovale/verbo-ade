import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { PeopleRepository } from '../repositories/people.repository';
import { CastService } from './cast.service';
import { MineService } from './mine.service';
import { PersonService } from './person.service';
import { PickService } from './pick.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-pick-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const VEGA =
  '---\nname: Vega\nruntime:\n  provider: claude-code\n  model: sonnet\n  effort: low\n  permissionMode: plan\n---\nRevise.';

/** Um projeto com o agente vega (Claude Code) na `.verbo`. */
function project(): string {
  const dir = folder();
  mkdirSync(join(dir, '.verbo/agents/vega'), { recursive: true });
  writeFileSync(join(dir, '.verbo/agents/vega/agent.md'), VEGA);
  return dir;
}

/** Duas contas do Claude Code e uma do Codex nesta máquina. */
function service(name: string | null): PickService {
  const disk = new FsAdapter('/');
  const registry = new RegistryRepository(new FsAdapter(folder()));
  registry.add({ id: 'claude-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' });
  registry.add({ id: 'claude-obra', provider: 'claude-code', label: 'Obra', auth: 'subscription' });
  registry.add({ id: 'codex', provider: 'codex', label: 'Codex', auth: 'subscription' });
  const person = new PersonService(new FixedMock([], name));
  const people = new PeopleRepository(disk);
  const cast = new CastService(
    new DefinitionsRepository(new FsAdapter(folder()), disk),
    new MineService(person, people),
  );
  return new PickService(person, people, cast, registry);
}

describe('PickService', () => {
  test('[PJPICS-BUS-U01] writes the account of the agent in the file of the person, and undoes it', async () => {
    const dir = project();
    expect(await service('Ana Souza').execute(dir, 'vega', 'claude-obra')).toStrictEqual({
      ok: true,
      value: { vega: 'claude-obra' },
    });
    expect(readFileSync(join(dir, '.verbo/people/ana-souza.yaml'), 'utf8')).toBe(
      'version: 1\nruntimes: {}\naccounts:\n  vega: claude-obra\n',
    );
    expect(await service('Ana Souza').execute(dir, 'vega', null)).toStrictEqual({
      ok: true,
      value: {},
    });
  });

  test('[PJPICS-BUS-U02] an account of another provider, or that does not exist, is refused', async () => {
    const dir = project();
    expect(await service('Ana Souza').execute(dir, 'vega', 'codex')).toStrictEqual({
      ok: false,
      error: {
        code: 'provider-mismatch',
        message: 'Vega roda no claude-code, e a conta codex é do codex.',
      },
    });
    expect(await service('Ana Souza').execute(dir, 'vega', 'sumida')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há conta "sumida".' },
    });
  });

  test('[PJPICS-BUS-U03] without a git user.name, or for an agent that is not in the project, nothing is written', async () => {
    const dir = project();
    expect(await service(null).execute(dir, 'vega', 'claude-obra')).toStrictEqual({
      ok: false,
      error: {
        code: 'no-person',
        message:
          'O git não diz quem você é neste projeto: configure o user.name (git config user.name "Seu Nome").',
      },
    });
    expect((await service('Ana Souza').execute(dir, 'sumido', 'claude-obra')).ok).toBe(false);
  });
});
