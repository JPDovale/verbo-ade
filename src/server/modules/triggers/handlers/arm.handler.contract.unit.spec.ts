import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { triggersContract } from '../../../../shared/contracts/triggers.contract';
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

/** O gatilho `revisao` como a interface o mostra: se dispara aqui e se está ligado para a pessoa. */
function revisao(repo: string, armed: boolean, person = armed) {
  return {
    project: repo,
    slug: 'revisao',
    ...DAILY,
    armed,
    person,
    next: '2026-12-01T09:00:00.000Z',
    running: false,
    runs: [],
  };
}

describe('ArmHandler (contract)', () => {
  test('[TGARMH-CTR-U01] serves the arm operation of the triggers contract', () => {
    expect(world().arm.contract).toBe(triggersContract.arm);
  });

  test('[TGARMH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const w = world();
    expect(await dispatch(w.arm, { project: w.repo, slug: 'revisao', on: true })).toStrictEqual({
      ok: true,
      value: revisao(w.repo, true),
    });
  });

  test('[TGARMH-CTR-U03] off only on this machine, the output of the contract says it is still on for the person', async () => {
    const w = world();
    await dispatch(w.arm, { project: w.repo, slug: 'revisao', on: true, scope: 'machine' });
    expect(
      await dispatch(w.arm, { project: w.repo, slug: 'revisao', on: false, scope: 'machine' }),
    ).toStrictEqual({ ok: true, value: revisao(w.repo, false, true) });
  });
});
