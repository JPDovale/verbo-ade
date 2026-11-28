import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock as RecordedDocker } from '../../../shared/providers/docker/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { ScriptedMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { CheckoutService } from './checkout.service';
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

/** Os sandboxes montados como em `sandboxHandlers`, sobre um repositório com `.verbo`. */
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
    new LeaseService(records, table, new RecordedDocker()),
    runs,
  );
  const start = new StartService(prepare, launch, view);
  const checkout = new CheckoutService(git, new FsAdapter(copies), new FixedClock());
  const create = new CreateService(checkout, records, start, view);
  const recipe = (text: string) => writeFileSync(join(repo, '.verbo/sandbox.yaml'), text);
  return { repo, copies, git, records, runs, supervisor, create, recipe };
}

describe('CreateService', () => {
  test('[CREA0-BUS-U01] without the recipe the sandbox is created and stays stopped, waiting for it', async () => {
    const { repo, copies, git, records, supervisor, create } = world();
    expect(
      await create.execute({ project: repo, name: 'Loja', from: 'main', branch: 'loja' }),
    ).toStrictEqual({
      ok: true,
      value: {
        id: 'loja-t1',
        kind: 'sandbox',
        project: repo,
        name: 'Loja',
        path: join(copies, 'loja-t1'),
        from: 'main',
        branch: 'loja',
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
          id: 'loja-t1',
          project: repo,
          name: 'Loja',
          path: join(copies, 'loja-t1'),
          from: 'main',
          branch: 'loja',
          ports: {},
          open: null,
          prepared: false,
          created: '2026-11-26T12:00:00.000Z',
        },
      ],
    });
    expect(git.worktrees).toStrictEqual([
      { path: join(copies, 'loja-t1'), checkout: { from: 'main', branch: 'loja' } },
    ]);
    expect(supervisor.spawned).toStrictEqual([]);
  });

  test('[CREA0-BUS-U02] with the recipe the sandbox is created with its ports and goes up', async () => {
    const { repo, copies, runs, supervisor, create, recipe } = world();
    recipe('version: 1\nsetup: [pnpm install]\nrun: pnpm dev\nports:\n  - env: PORT\n');
    expect(
      await create.execute({ project: repo, name: 'Loja', from: 'main', branch: null }),
    ).toStrictEqual({
      ok: true,
      value: {
        id: 'loja-t1',
        kind: 'sandbox',
        project: repo,
        name: 'Loja',
        path: join(copies, 'loja-t1'),
        from: 'main',
        branch: null,
        ports: { PORT: 20000 },
        status: 'preparing',
        url: 'http://localhost:20000',
        error: null,
      },
    });
    await settle();
    expect(supervisor.spawned.map((spawned) => [spawned.script, spawned.cwd])).toStrictEqual([
      ['pnpm install', join(copies, 'loja-t1')],
      ['pnpm dev', join(copies, 'loja-t1')],
    ]);
    expect(runs.status('loja-t1')).toBe('running');
  });

  test('[CREA0-BUS-U03] a checkout that fails creates nothing', async () => {
    const { repo, copies, records, create } = world();
    expect(
      await create.execute({ project: repo, name: 'Loja', from: 'dev', branch: null }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'unknown-branch', message: 'A branch dev não existe no repositório.' },
    });
    expect(records.all()).toStrictEqual({ ok: true, value: [] });
    expect(readdirSync(copies)).toStrictEqual([]);
  });

  test('[CREA0-BUS-U04] an invalid recipe is told, and the sandbox stays created for it to be fixed', async () => {
    const { repo, copies, records, create, recipe } = world();
    recipe('version: 1\nrun: pnpm dev\n');
    expect(
      await create.execute({ project: repo, name: 'Loja', from: 'main', branch: null }),
    ).toStrictEqual({
      ok: true,
      value: {
        id: 'loja-t1',
        kind: 'sandbox',
        project: repo,
        name: 'Loja',
        path: join(copies, 'loja-t1'),
        from: 'main',
        branch: null,
        ports: {},
        status: 'failed',
        url: null,
        error: '.verbo/sandbox.yaml: ports: Invalid input: expected array, received undefined',
      },
    });
    expect(existsSync(join(copies, 'loja-t1'))).toBe(true);
    expect(records.get('loja-t1')).toStrictEqual({
      ok: true,
      value: {
        id: 'loja-t1',
        project: repo,
        name: 'Loja',
        path: join(copies, 'loja-t1'),
        from: 'main',
        branch: null,
        ports: {},
        open: null,
        prepared: false,
        created: '2026-11-26T12:00:00.000Z',
      },
    });
  });
});
