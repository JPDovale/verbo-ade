import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock as RecordedDocker } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { ScriptedMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { RegisterService } from './register.service';
import { CopyService } from './copy.service';
import { CreateService } from './create.service';
import { IsolateService } from './isolate.service';
import { LaunchService } from './launch.service';
import { LeaseService } from './lease.service';
import { PlanService } from './plan.service';
import { PrepareService } from './prepare.service';
import { RunService } from './run.service';
import { StageService } from './stage.service';
import { StartService } from './start.service';
import { ViewService } from './view.service';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';
import { GatherService } from './gather.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-create-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Deixa rodar tudo o que já está na fila das promessas (sem esperar tempo nenhum). */
function settle(): Promise<void> {
  return new Promise<void>((done) => {
    setImmediate(() => {
      done();
    });
  });
}

/** Os sandboxes montados como em `sandboxing`, sobre um repositório com `.verbo`, na branch main. */
function world() {
  const repo = folder();
  mkdirSync(join(repo, '.verbo'));
  const copies = folder();
  const disk = new FsAdapter('/');
  const git = new FixedMock([repo], 'Ana Souza', { all: ['main'], current: 'main' });
  const records = new RecordsRepository(new FsAdapter(folder()));
  const runs = new RunsRepository();
  const table = new TableMock();
  const supervisor = new ScriptedMock({ 'pnpm install': 0 });
  const view = new ViewService(runs);
  const run = new RunService(runs, supervisor, table);
  const compose = new YamlAdapter();
  const stage = new StageService(
    new CopyService(disk, runs),
    new IsolateService(disk, compose, new RecordedDocker()),
  );
  const launch = new LaunchService(records, runs, stage, run);
  const prepare = new PrepareService(
    records,
    new PlanService(new RecipesRepository(disk), disk, compose),
    new LeaseService(records, table, new RecordedDocker(), new MemoryLog()),
    runs,
  );
  const start = new StartService(prepare, launch, view, new MemoryLog());
  const register = new RegisterService(records, git, new FsAdapter(copies), new FixedClock());
  const create = new CreateService(register, new GatherService(start, view), view);
  const recipe = (text: string) => writeFileSync(join(repo, '.verbo/sandbox.yaml'), text);
  return { repo, copies, git, records, runs, supervisor, create, recipe };
}

describe('CreateService', () => {
  test('[CREA0-BUS-U01] without the recipe the folder gets its sandbox, no copy nor branch, stopped and waiting for it', async () => {
    const { repo, copies, git, records, supervisor, create } = world();
    expect(await create.execute(repo)).toStrictEqual({
      ok: true,
      value: {
        id: 'main-t1',
        kind: 'sandbox',
        project: repo,
        name: 'main',
        path: repo,
        from: 'main',
        branch: 'main',
        ports: {},
        status: 'stopped',
        url: null,
        error: null,
      },
    });
    expect(records.all()).toStrictEqual({
      ok: true,
      value: [
        {
          id: 'main-t1',
          project: repo,
          name: 'main',
          path: repo,
          from: 'main',
          branch: 'main',
          ports: {},
          open: null,
          prepared: false,
          created: '2026-11-26T12:00:00.000Z',
          kind: 'sandbox',
          sidecar: join(copies, 'main-t1.docker'),
        },
      ],
    });
    expect(git.worktrees).toStrictEqual([]);
    expect(supervisor.spawned).toStrictEqual([]);
  });

  test('[CREA0-BUS-U02] with the recipe the application goes up in the folder itself, with ports of its own', async () => {
    const { repo, runs, supervisor, create, recipe } = world();
    recipe('version: 1\nsetup: [pnpm install]\nrun: pnpm dev\nports:\n  - env: PORT\n');
    expect(await create.execute(repo)).toStrictEqual({
      ok: true,
      value: {
        id: 'main-t1',
        kind: 'sandbox',
        project: repo,
        name: 'main',
        path: repo,
        from: 'main',
        branch: 'main',
        ports: { PORT: 20000 },
        status: 'preparing',
        url: 'http://localhost:20000',
        error: null,
      },
    });
    await settle();
    expect(supervisor.spawned.map((spawned) => [spawned.script, spawned.cwd])).toStrictEqual([
      ['pnpm install', repo],
      ['pnpm dev', repo],
    ]);
    expect(runs.status('main-t1')).toBe('running');
  });

  test('[CREA0-BUS-U03] the same folder again is the same sandbox, not a second one', async () => {
    const { repo, copies, git, create } = world();
    const first = await create.execute(repo);
    expect(await create.execute(repo)).toStrictEqual(first);
    expect(readdirSync(copies)).toStrictEqual(['main-t1.docker']);
    expect(git.worktrees).toStrictEqual([]);
  });

  test('[CREA0-BUS-U04] a folder outside a repository registers nothing', async () => {
    const { copies, records, create } = world();
    const outside = folder();
    expect(await create.execute(outside)).toStrictEqual({
      ok: false,
      error: { code: 'not-a-repository', message: `${outside} não está num repositório git.` },
    });
    expect(records.all()).toStrictEqual({ ok: true, value: [] });
    expect(readdirSync(copies)).toStrictEqual([]);
  });

  test('[CREA0-BUS-U05] an invalid recipe is told, and the sandbox stays registered for it to be fixed', async () => {
    const { repo, records, create, recipe } = world();
    recipe('version: 1\nrun: pnpm dev\n');
    expect(await create.execute(repo)).toStrictEqual({
      ok: true,
      value: {
        id: 'main-t1',
        kind: 'sandbox',
        project: repo,
        name: 'main',
        path: repo,
        from: 'main',
        branch: 'main',
        ports: {},
        status: 'failed',
        url: null,
        error: '.verbo/sandbox.yaml: ports: Invalid input: expected array, received undefined',
      },
    });
    expect(records.get('main-t1').ok).toBe(true);
  });
});
