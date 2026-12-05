import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { projectsContract } from '../../../../shared/contracts/projects.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { ManifestsRepository } from '../repositories/manifests.repository';
import { OpenedRepository } from '../repositories/opened.repository';
import { PeopleRepository } from '../repositories/people.repository';
import { AddService } from '../services/add.service';
import { ChooseService } from '../services/choose.service';
import { DescribeService } from '../services/describe.service';
import { ListService } from '../services/list.service';
import { MineService } from '../services/mine.service';
import { PersonService } from '../services/person.service';
import { RemoveService } from '../services/remove.service';
import { AddHandler } from './add.handler';
import { ChooseHandler } from './choose.handler';
import { ListHandler } from './list.handler';
import { MineHandler } from './mine.handler';
import { RemoveHandler } from './remove.handler';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { RuntimeService } from '../../connections/services/runtime.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-projects-handlers-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const CODEX = {
  provider: 'codex',
  model: 'gpt-5.5',
  reasoningEffort: 'high',
  approvalPolicy: 'never',
  sandbox: 'workspace-write',
} as const;

/** Um repositório com a `.verbo` (o nome Loja e o agente vega), a pasta privada e os handlers. */
function world() {
  const repo = folder();
  mkdirSync(join(repo, '.verbo/agents/vega'), { recursive: true });
  writeFileSync(join(repo, '.verbo/verbo.yaml'), 'version: 1\nname: Loja\n');
  writeFileSync(
    join(repo, '.verbo/agents/vega/agent.md'),
    '---\nname: Vega\nruntime:\n  provider: claude-code\n  model: sonnet\n  effort: low\n  permissionMode: plan\n---\nRevise.',
  );
  const disk = new FsAdapter('/');
  const git = new FixedMock([repo], 'Ana Souza');
  const person = new PersonService(git);
  const manifests = new ManifestsRepository(disk);
  const opened = new OpenedRepository(new FsAdapter(folder()));
  const people = new PeopleRepository(disk);
  const described = new DescribeService(manifests, person);
  return {
    repo,
    list: new ListHandler(new ListService(opened, described)),
    add: new AddHandler(new AddService(git, manifests, opened, described)),
    remove: new RemoveHandler(new RemoveService(opened)),
    mine: new MineHandler(new MineService(person, people)),
    choose: new ChooseHandler(
      new ChooseService(
        person,
        people,
        new DefinitionsRepository(new FsAdapter(folder()), disk),
        new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
      ),
    ),
  };
}

describe('ChooseHandler (contract)', () => {
  test('[PJCHOH-CTR-U01] serves the choose operation of the projects contract', () => {
    expect(world().choose.contract).toBe(projectsContract.choose);
  });

  test('[PJCHOH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const w = world();
    expect(await dispatch(w.choose, { path: w.repo, agent: 'vega', runtime: CODEX })).toStrictEqual(
      { ok: true, value: { runtimes: { vega: CODEX } } },
    );
  });
});
