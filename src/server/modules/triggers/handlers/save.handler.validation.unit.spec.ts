import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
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
import { ArmService } from '../services/arm.service';
import { ListService } from '../services/list.service';
import { RemoveService } from '../services/remove.service';
import { RunsService } from '../services/runs.service';
import { SaveService } from '../services/save.service';
import { ScanService } from '../services/scan.service';
import { ToggleService } from '../services/toggle.service';
import { WriteService } from '../services/write.service';
import { ArmHandler } from './arm.handler';
import { ListHandler } from './list.handler';
import { RemoveHandler } from './remove.handler';
import { SaveHandler } from './save.handler';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-triggers-handlers-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const NOW = '2026-12-01T08:30:00.000Z';

const DAILY = { name: 'Revisão diária', agent: 'vega', cron: '0 9 * * *', timezone: 'UTC' };

const CLAUDE = {
  provider: 'claude-code' as const,
  model: 'claude-opus-5-5',
  effort: 'high' as const,
  permissionMode: 'acceptEdits' as const,
  allowedTools: [],
  disallowedTools: [],
};

/** O agente `vega` do projeto. */
const VEGA = { slug: 'vega', name: 'Vega', description: '', runtime: CLAUDE, systemPrompt: '' };

/**
 * Um projeto aberto com o agente vega e o gatilho `revisao`, a pasta privada, o relógio, o git da
 * Ana e os handlers.
 */
function world() {
  const repo = folder();
  const secret = new FsAdapter(folder());
  const disk = new FsAdapter('/');
  const definitions = new DefinitionsRepository(new FsAdapter(folder()), disk);
  definitions.write(VEGA, repo);
  const opened = new OpenedRepository(secret);
  opened.add(repo);
  const files = new FilesRepository(disk);
  files.write(repo, 'revisao', DAILY);
  const state = new StateRepository(secret);
  const people = new PeopleRepository(disk);
  const person = new PersonService(new GitMock([repo], 'Ana Souza'));
  const clock = new FixedMock(NOW);
  const runs = new RunsService(state, new TurnsRepository());
  const list = new ListService(opened, new ScanService(files, person, people, runs), clock);
  const toggle = new ToggleService(person, people, state, clock);
  const write = new WriteService(files, definitions, state, clock);
  const arm = new ArmService(files, toggle, list);
  return {
    repo,
    files,
    people,
    list: new ListHandler(list),
    arm: new ArmHandler(arm),
    remove: new RemoveHandler(new RemoveService(files, person, people, state)),
    save: new SaveHandler(new SaveService(write, toggle, list)),
  };
}

describe('SaveHandler (validation)', () => {
  test('[TGSAVH-VAL-U01] refuses a cron that cannot be read, and writes nothing', async () => {
    const w = world();
    expect(
      await dispatch(w.save, { project: w.repo, slug: 'revisao', ...DAILY, cron: '61 * * * *' }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'cron: O minuto "61" sai da faixa de 0 a 59.' },
    });
    expect(w.files.read(w.repo, 'revisao')).toStrictEqual({ ok: true, value: DAILY });
  });

  test('[TGSAVH-VAL-U02] refuses a timezone the system does not know', async () => {
    const w = world();
    expect(
      await dispatch(w.save, { project: w.repo, ...DAILY, timezone: 'Lua/Base' }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'timezone: Use um fuso da IANA, como America/Sao_Paulo.',
      },
    });
  });

  test('[TGSAVH-VAL-U03] refuses a slug that is not kebab-case and a missing name', async () => {
    const w = world();
    const nameless = { agent: 'vega', cron: '0 9 * * *', timezone: 'UTC' };
    expect(await dispatch(w.save, { project: w.repo, slug: 'Revisão', ...nameless })).toStrictEqual(
      {
        ok: false,
        error: {
          code: 'invalid-input',
          message:
            'slug: Use kebab-case: letras minúsculas, dígitos e hífens.; name: Invalid input: expected string, received undefined',
        },
      },
    );
  });
});
