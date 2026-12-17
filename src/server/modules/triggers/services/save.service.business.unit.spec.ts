import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { TurnsRepository } from '../../chats/repositories/turns.repository';
import { OpenedRepository } from '../../projects/repositories/opened.repository';
import { PeopleRepository } from '../../projects/repositories/people.repository';
import { PersonService } from '../../projects/services/person.service';
import { FilesRepository } from '../repositories/files.repository';
import { StateRepository } from '../repositories/state.repository';
import { ListService } from './list.service';
import { RunsService } from './runs.service';
import { SaveService } from './save.service';
import { ScanService } from './scan.service';
import { ToggleService } from './toggle.service';
import { WriteService } from './write.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-triggers-save-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const NOW = '2026-12-01T08:30:00.000Z';
const LATER = '2026-12-02T10:15:00.000Z';

const CLAUDE = {
  provider: 'claude-code' as const,
  model: 'claude-opus-5-5',
  effort: 'high' as const,
  permissionMode: 'acceptEdits' as const,
  allowedTools: [],
  disallowedTools: [],
};

/** Os agentes `vega` (no projeto) e `sirius` (só na pasta de configuração). */
const VEGA = { slug: 'vega', name: 'Vega', description: '', runtime: CLAUDE, systemPrompt: '' };
const SIRIUS = { ...VEGA, slug: 'sirius', name: 'Sirius' };

const DAILY = { name: 'Revisão diária', agent: 'vega', cron: '0 9 * * *', timezone: 'UTC' };

/** Um projeto com o agente vega, a pasta privada, o relógio e o git com o autor dado. */
function world(author: string | null = 'Ana Souza') {
  const repo = folder();
  const secret = new FsAdapter(folder());
  const disk = new FsAdapter('/');
  const definitions = new DefinitionsRepository(new FsAdapter(folder()), disk);
  definitions.write(VEGA, repo);
  definitions.write(SIRIUS);
  const files = new FilesRepository(disk);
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
  const toggle = new ToggleService(person, people, state, clock);
  const write = new WriteService(files, definitions, state, clock);
  return {
    repo,
    files,
    state,
    people,
    clock,
    save: new SaveService(write, toggle, list),
  };
}

describe('SaveService', () => {
  test('[TGSAVS-BUS-U01] a new trigger takes its slug from the name and comes out armed for its creator', async () => {
    const w = world();
    expect(await w.save.execute({ project: w.repo, ...DAILY })).toStrictEqual({
      ok: true,
      value: {
        project: w.repo,
        slug: 'revisao-diaria',
        ...DAILY,
        armed: true,
        person: true,
        next: '2026-12-01T09:00:00.000Z',
        running: false,
        runs: [],
      },
    });
    expect(readFileSync(join(w.repo, '.verbo/triggers/revisao-diaria.yaml'), 'utf8')).toBe(
      'name: Revisão diária\nagent: vega\ncron: 0 9 * * *\ntimezone: UTC\n',
    );
    expect(w.people.armed(w.repo, 'ana-souza')).toStrictEqual({
      ok: true,
      value: ['revisao-diaria'],
    });
    expect(w.state.read(w.repo, 'revisao-diaria')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: NOW, runs: [] },
    });
  });

  test('[TGSAVS-BUS-U02] a new trigger with a name already taken gets a number at the end', async () => {
    const w = world();
    await w.save.execute({ project: w.repo, ...DAILY });
    const second = await w.save.execute({ project: w.repo, ...DAILY, cron: '0 18 * * *' });
    expect(second.ok && second.value.slug).toBe('revisao-diaria-2');
    expect(w.files.read(w.repo, 'revisao-diaria')).toStrictEqual({ ok: true, value: DAILY });
  });

  test('[TGSAVS-BUS-U03] a name with no letter nor digit becomes the slug gatilho', async () => {
    const w = world();
    const saved = await w.save.execute({ project: w.repo, ...DAILY, name: '!!!' });
    expect(saved.ok && saved.value.slug).toBe('gatilho');
  });

  test('[TGSAVS-BUS-U04] without a git user.name the new trigger is saved, armed for nobody', async () => {
    const w = world(null);
    const saved = await w.save.execute({ project: w.repo, ...DAILY });
    expect(saved.ok && [saved.value.slug, saved.value.armed]).toStrictEqual([
      'revisao-diaria',
      false,
    ]);
    expect(existsSync(join(w.repo, '.verbo/people'))).toBe(false);
  });

  test('[TGSAVS-BUS-U05] the agent must be one of the project, not only of the configuration folder', async () => {
    const w = world();
    expect(await w.save.execute({ project: w.repo, ...DAILY, agent: 'sirius' })).toStrictEqual({
      ok: false,
      error: {
        code: 'not-found',
        message: `O agente sirius não está neste projeto: ${w.repo.slice(1)}/.verbo/agents/sirius/agent.md não existe.`,
      },
    });
    expect(existsSync(join(w.repo, '.verbo/triggers'))).toBe(false);
  });

  test('[TGSAVS-BUS-U06] editing rewrites the file and counts the slots again from now, keeping who armed it', async () => {
    const w = world();
    await w.save.execute({ project: w.repo, ...DAILY });
    w.clock.set(LATER);
    const edited = { ...DAILY, name: 'Revisão da tarde', cron: '0 15 * * *' };
    expect(
      await w.save.execute({ project: w.repo, slug: 'revisao-diaria', ...edited }),
    ).toStrictEqual({
      ok: true,
      value: {
        project: w.repo,
        slug: 'revisao-diaria',
        ...edited,
        armed: true,
        person: true,
        next: '2026-12-02T15:00:00.000Z',
        running: false,
        runs: [],
      },
    });
    expect(w.state.read(w.repo, 'revisao-diaria')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: LATER, runs: [] },
    });
  });

  test('[TGSAVS-BUS-U07] editing a slug that does not exist writes nothing', async () => {
    const w = world();
    expect(await w.save.execute({ project: w.repo, slug: 'nada', ...DAILY })).toStrictEqual({
      ok: false,
      error: {
        code: 'not-found',
        message: `${w.repo.slice(1)}/.verbo/triggers/nada.yaml não existe.`,
      },
    });
    expect(existsSync(join(w.repo, '.verbo/triggers'))).toBe(false);
  });

  test('[TGSAVS-BUS-U08] a file that does not read is repaired by editing it', async () => {
    const w = world();
    mkdirSync(join(w.repo, '.verbo/triggers'), { recursive: true });
    writeFileSync(join(w.repo, '.verbo/triggers/quebrado.yaml'), 'name: [');
    expect(await w.save.execute({ project: w.repo, slug: 'quebrado', ...DAILY })).toStrictEqual({
      ok: true,
      value: {
        project: w.repo,
        slug: 'quebrado',
        ...DAILY,
        armed: false,
        person: false,
        next: '2026-12-01T09:00:00.000Z',
        running: false,
        runs: [],
      },
    });
  });

  test('[TGSAVS-BUS-U09] editing a trigger off on this machine keeps it off here and on for the person', async () => {
    const w = world();
    await w.save.execute({ project: w.repo, ...DAILY });
    w.state.arm(w.repo, 'revisao-diaria', false, NOW);
    w.clock.set(LATER);
    const edited = await w.save.execute({ project: w.repo, slug: 'revisao-diaria', ...DAILY });
    expect(edited.ok && [edited.value.armed, edited.value.person]).toStrictEqual([false, true]);
    expect(w.state.read(w.repo, 'revisao-diaria')).toStrictEqual({
      ok: true,
      value: { armed: false, handled: LATER, runs: [] },
    });
    expect(w.people.armed(w.repo, 'ana-souza')).toStrictEqual({
      ok: true,
      value: ['revisao-diaria'],
    });
  });
});
