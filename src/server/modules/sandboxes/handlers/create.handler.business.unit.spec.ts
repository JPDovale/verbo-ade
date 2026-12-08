import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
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
import { CopyService } from '../services/copy.service';
import { CreateService } from '../services/create.service';
import { DiscardService } from '../services/discard.service';
import { IsolateService } from '../services/isolate.service';
import { LaunchService } from '../services/launch.service';
import { LeaseService } from '../services/lease.service';
import { ListService } from '../services/list.service';
import { LogService } from '../services/log.service';
import { PlanService } from '../services/plan.service';
import { PrepareService } from '../services/prepare.service';
import { RecipeService } from '../services/recipe.service';
import { RemoveService } from '../services/remove.service';
import { RetireService } from '../services/retire.service';
import { RunService } from '../services/run.service';
import { SaveService } from '../services/save.service';
import { StageService } from '../services/stage.service';
import { StartService } from '../services/start.service';
import { StopService } from '../services/stop.service';
import { SuggestService } from '../services/suggest.service';
import { ViewService } from '../services/view.service';
import { CreateHandler } from './create.handler';
import { ListHandler } from './list.handler';
import { LogHandler } from './log.handler';
import { RecipeHandler } from './recipe.handler';
import { RemoveHandler } from './remove.handler';
import { SaveHandler } from './save.handler';
import { StartHandler } from './start.handler';
import { StopHandler } from './stop.handler';

import { RegisterService } from '../services/register.service';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';
import { GatherService } from '../services/gather.service';
import { DisbandService } from '../services/disband.service';
const roots: string[] = [];
const supervisors: ScriptedMock[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-handlers-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  // A aplicação de mentira de quem ficou no ar termina aqui, para nada ficar esperando.
  supervisors.splice(0).forEach((supervisor) => supervisor.spawned.forEach((run) => run.finish(0)));
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/**
 * A receita do projeto: instala com `pnpm install` (que termina sozinho, com 0), sobe com `pnpm dev`
 * (que roda até alguém parar ou terminar), com duas portas e uma variável que usa uma delas.
 */
const RECIPE =
  'version: 1\nsetup:\n  - pnpm install\nrun: pnpm dev\nports:\n  - env: PORT\n    open: true\n  - env: API_PORT\nenv:\n  API_URL: http://localhost:${API_PORT}\n';

/**
 * Um repositório (com a receita), a pasta privada, a pasta dos sandboxes e os handlers ligados como no
 * servidor, com dublês: o git conhece `develop` e `main`, as portas `busy` estão ocupadas, os
 * comandos de `quick` terminam sozinhos e os de `broken` nem começam; os ids saem do relógio parado
 * (`t1`, `t2`…).
 */
function world(
  busy: readonly number[] = [],
  quick: Readonly<Record<string, number>> = { 'pnpm install': 0 },
  broken: readonly string[] = [],
) {
  const repo = folder();
  const copies = folder();
  mkdirSync(join(repo, '.verbo'));
  writeFileSync(join(repo, '.verbo/verbo.yaml'), 'version: 1\nname: Loja\n');
  writeFileSync(join(repo, '.verbo/sandbox.yaml'), RECIPE);
  const disk = new FsAdapter('/');
  const folders = new FsAdapter(copies);
  const git = new FixedMock([repo], 'Ana Souza', { all: ['develop', 'main'], current: 'main' });
  const ports = new TableMock(busy);
  const supervisor = new ScriptedMock(quick, broken);
  supervisors.push(supervisor);
  const records = new RecordsRepository(new FsAdapter(folder()));
  const recipes = new RecipesRepository(disk);
  const runs = new RunsRepository();
  const view = new ViewService(runs);
  const run = new RunService(runs, supervisor, ports);
  const docker = new RecordedDocker();
  const compose = new YamlAdapter();
  const isolate = new IsolateService(disk, compose, docker);
  const stage = new StageService(new CopyService(disk, runs), isolate);
  const launch = new LaunchService(records, runs, stage, run);
  const plans = new PlanService(recipes, disk, compose);
  const prepare = new PrepareService(
    records,
    plans,
    new LeaseService(records, ports, new RecordedDocker(), new MemoryLog()),
    runs,
  );
  const start = new StartService(prepare, launch, view, new MemoryLog());
  const stop = new StopService(records, runs, view, docker);
  return {
    repo,
    copies,
    git,
    supervisor,
    list: new ListHandler(new ListService(records, view)),
    create: new CreateHandler(
      new CreateService(
        new RegisterService(records, git, folders, new FixedClock()),
        new GatherService(start, view),
        view,
      ),
    ),
    start: new StartHandler(new GatherService(start, view)),
    stop: new StopHandler(stop),
    remove: new RemoveHandler(
      new DisbandService(
        records,
        new RetireService(
          records,
          git,
          new RemoveService(records, runs, new DiscardService(git, folders, docker), stop),
        ),
      ),
    ),
    log: new LogHandler(new LogService(records, runs)),
    recipe: new RecipeHandler(new RecipeService(recipes, new SuggestService(disk))),
    save: new SaveHandler(new SaveService(recipes)),
  };
}

type World = ReturnType<typeof world>;

/** O sandbox da pasta do repositório, o primeiro criado (`main-t1`), na branch `main` em que ela está. */
function vitrine(w: World, fields: Record<string, unknown> = {}) {
  return {
    id: 'main-t1',
    kind: 'sandbox',
    project: w.repo,
    name: 'main',
    path: w.repo,
    from: 'main',
    branch: 'main',
    ports: { PORT: 20000, API_PORT: 20001 },
    status: 'preparing',
    url: 'http://localhost:20000',
    error: null,
    ...fields,
  };
}

/** No ar: a porta que diz que a aplicação subiu respondeu. */
const RUNNING = { status: 'running', health: { PORT: true } };

/** O Vitrine criado com uma receita sem `run` e sem portas: caído, com o motivo. */
const INVALID = {
  ports: {},
  status: 'failed',
  url: null,
  error:
    '.verbo/sandbox.yaml: ports: Too small: expected array to have >=1 items; run: Diga como a aplicação sobe: o run, ou o run de cada porta.',
} as const;

/** Cria o Vitrine e espera a aplicação dele ficar no ar. */
async function running(w: World) {
  await dispatch(w.create, { folder: w.repo });
  await vi.waitFor(async () =>
    expect(await dispatch(w.list, {})).toStrictEqual({
      ok: true,
      value: { sandboxes: [vitrine(w, RUNNING)], limits: {} },
    }),
  );
}

describe('CreateHandler', () => {
  test('[CREATE-BUS-U01] starts the application in the folder itself, with ports of its own, without a copy or a branch', async () => {
    const w = world();
    expect(await dispatch(w.create, { folder: w.repo })).toStrictEqual({
      ok: true,
      value: vitrine(w),
    });
    await vi.waitFor(async () =>
      expect(await dispatch(w.list, {})).toStrictEqual({
        ok: true,
        value: { sandboxes: [vitrine(w, RUNNING)], limits: {} },
      }),
    );
    expect(w.supervisor.spawned.map((run) => [run.script, run.cwd])).toStrictEqual([
      ['pnpm install', w.repo],
      ['pnpm dev', w.repo],
    ]);
    expect(w.supervisor.spawned[1]?.env.API_URL).toBe('http://localhost:20001');
    expect(w.git.worktrees).toStrictEqual([]);
    expect(existsSync(join(w.copies, 'main-t1.docker'))).toBe(true);
  });

  test('[CREATE-BUS-U02] without the recipe, the sandbox is registered and stays stopped, without ports', async () => {
    const w = world();
    rmSync(join(w.repo, '.verbo/sandbox.yaml'));
    const stopped = vitrine(w, { ports: {}, status: 'stopped', url: null });
    expect(await dispatch(w.create, { folder: w.repo })).toStrictEqual({
      ok: true,
      value: stopped,
    });
    expect(w.supervisor.spawned).toStrictEqual([]);
    expect(await dispatch(w.list, {})).toStrictEqual({
      ok: true,
      value: { sandboxes: [stopped], limits: {} },
    });
  });

  test('[CREATE-BUS-U03] the same folder again is the same sandbox, and nothing runs twice', async () => {
    const w = world();
    await running(w);
    expect(await dispatch(w.create, { folder: w.repo })).toStrictEqual({
      ok: true,
      value: vitrine(w, RUNNING),
    });
    expect(w.supervisor.spawned.map((run) => run.script)).toStrictEqual([
      'pnpm install',
      'pnpm dev',
    ]);
  });

  test('[CREATE-BUS-U04] another folder gets other ports, never the ones of the first', async () => {
    const w = world();
    await running(w);
    expect(await dispatch(w.create, { folder: join(w.repo, 'copias/outro') })).toStrictEqual({
      ok: true,
      value: vitrine(w, {
        id: 'main-t2',
        path: join(w.repo, 'copias/outro'),
        ports: { PORT: 20002, API_PORT: 20003 },
        url: 'http://localhost:20002',
      }),
    });
  });

  test('[CREATE-BUS-U05] busy ports are skipped', async () => {
    const w = world([20000]);
    expect(await dispatch(w.create, { folder: w.repo })).toStrictEqual({
      ok: true,
      value: vitrine(w, { ports: { PORT: 20001, API_PORT: 20002 }, url: 'http://localhost:20001' }),
    });
  });

  test('[CREATE-BUS-U06] in the worktree of an agent, the application starts in that worktree', async () => {
    const w = world();
    const copy = join(w.repo, 'copias/busca');
    const created = await dispatch(w.create, { folder: copy });
    expect(created).toStrictEqual({ ok: true, value: vitrine(w, { path: copy }) });
    await vi.waitFor(() =>
      expect(w.supervisor.spawned.map((run) => run.cwd)).toStrictEqual([copy, copy]),
    );
    expect(w.git.worktrees).toStrictEqual([]);
  });

  test('[CREATE-BUS-U07] a folder outside a repository is refused, and nothing is registered', async () => {
    const w = world();
    const outside = folder();
    expect(await dispatch(w.create, { folder: outside })).toStrictEqual({
      ok: false,
      error: { code: 'not-a-repository', message: `${outside} não está num repositório git.` },
    });
    expect(await dispatch(w.list, {})).toStrictEqual({
      ok: true,
      value: { sandboxes: [], limits: {} },
    });
    expect(readdirSync(w.copies)).toStrictEqual([]);
  });

  test('[CREATE-BUS-U08] after the sandbox is removed, the folder gets a new one', async () => {
    const w = world();
    await running(w);
    await dispatch(w.remove, { id: 'main-t1' });
    expect(await dispatch(w.create, { folder: w.repo })).toStrictEqual({
      ok: true,
      value: vitrine(w, { id: 'main-t2' }),
    });
  });

  test('[CREATE-BUS-U09] with an invalid recipe the sandbox is still registered, failed with the reason', async () => {
    const w = world();
    writeFileSync(join(w.repo, '.verbo/sandbox.yaml'), 'version: 1\nports: []\n');
    expect(await dispatch(w.create, { folder: w.repo })).toStrictEqual({
      ok: true,
      value: vitrine(w, INVALID),
    });
    expect(await dispatch(w.list, {})).toStrictEqual({
      ok: true,
      value: { sandboxes: [vitrine(w, INVALID)], limits: {} },
    });
  });
});
