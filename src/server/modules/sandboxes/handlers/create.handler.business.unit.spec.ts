import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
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
import { CheckoutService } from '../services/checkout.service';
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
    new LeaseService(records, ports, new RecordedDocker()),
    runs,
  );
  const start = new StartService(prepare, launch, view);
  const stop = new StopService(records, runs, view, docker);
  const checkout = new CheckoutService(git, folders, new FixedClock());
  return {
    repo,
    copies,
    git,
    supervisor,
    list: new ListHandler(new ListService(records, view)),
    create: new CreateHandler(new CreateService(checkout, records, start, view)),
    start: new StartHandler(start),
    stop: new StopHandler(stop),
    remove: new RemoveHandler(
      new RemoveService(records, runs, new DiscardService(git, folders, docker), stop),
    ),
    log: new LogHandler(new LogService(records, runs)),
    recipe: new RecipeHandler(new RecipeService(recipes, new SuggestService(disk))),
    save: new SaveHandler(new SaveService(recipes)),
  };
}

type World = ReturnType<typeof world>;

/** O sandbox Vitrine, o primeiro criado (`vitrine-t1`), saindo de `main` na branch `vitrine`. */
function vitrine(w: World, fields: Record<string, unknown> = {}) {
  return {
    id: 'vitrine-t1',
    kind: 'sandbox',
    project: w.repo,
    name: 'Vitrine',
    path: join(w.copies, 'vitrine-t1'),
    from: 'main',
    branch: 'vitrine',
    ports: { PORT: 20000, API_PORT: 20001 },
    status: 'preparing',
    url: 'http://localhost:20000',
    error: null,
    ...fields,
  };
}

/** O Vitrine criado com uma receita sem `run` e sem portas: caído, com o motivo. */
const INVALID = {
  ports: {},
  status: 'failed',
  url: null,
  error:
    '.verbo/sandbox.yaml: run: Invalid input: expected string, received undefined; ports: Too small: expected array to have >=1 items',
} as const;

/** Cria o Vitrine e espera a aplicação dele ficar no ar. */
async function running(w: World) {
  await dispatch(w.create, { project: w.repo, name: 'Vitrine', from: 'main', branch: 'vitrine' });
  await vi.waitFor(async () =>
    expect(await dispatch(w.list, {})).toStrictEqual({
      ok: true,
      value: { sandboxes: [vitrine(w, { status: 'running' })] },
    }),
  );
}

describe('CreateHandler', () => {
  test('[CREATE-BUS-U01] creates the sandbox in a worktree of its own, with its ports, and starts it', async () => {
    const w = world();
    expect(
      await dispatch(w.create, {
        project: w.repo,
        name: 'Vitrine',
        from: 'main',
        branch: 'vitrine',
      }),
    ).toStrictEqual({ ok: true, value: vitrine(w) });
    expect(w.git.worktrees).toStrictEqual([
      { path: join(w.copies, 'vitrine-t1'), checkout: { from: 'main', branch: 'vitrine' } },
    ]);
    expect(existsSync(join(w.copies, 'vitrine-t1'))).toBe(true);
    await vi.waitFor(async () =>
      expect(await dispatch(w.list, {})).toStrictEqual({
        ok: true,
        value: { sandboxes: [vitrine(w, { status: 'running' })] },
      }),
    );
    expect(w.supervisor.spawned.map((run) => [run.script, run.cwd])).toStrictEqual([
      ['pnpm install', join(w.copies, 'vitrine-t1')],
      ['pnpm dev', join(w.copies, 'vitrine-t1')],
    ]);
    expect(w.supervisor.spawned[1]?.env).toStrictEqual({
      API_URL: 'http://localhost:20001',
      PORT: '20000',
      API_PORT: '20001',
      SANDBOX_ID: 'vitrine-t1',
      SANDBOX_NAME: 'Vitrine',
      COMPOSE_PROJECT_NAME: 'verbo-vitrine-t1',
    });
  });

  test('[CREATE-BUS-U02] without the recipe, the sandbox is created and stays stopped, without ports', async () => {
    const w = world();
    rmSync(join(w.repo, '.verbo/sandbox.yaml'));
    const created = vitrine(w, { ports: {}, status: 'stopped', url: null });
    expect(
      await dispatch(w.create, {
        project: w.repo,
        name: 'Vitrine',
        from: 'main',
        branch: 'vitrine',
      }),
    ).toStrictEqual({ ok: true, value: created });
    expect(await dispatch(w.list, {})).toStrictEqual({ ok: true, value: { sandboxes: [created] } });
    expect(w.supervisor.spawned).toStrictEqual([]);
  });

  test('[CREATE-BUS-U03] a null branch leaves the HEAD detached in the base', async () => {
    const w = world();
    rmSync(join(w.repo, '.verbo/sandbox.yaml'));
    expect(
      await dispatch(w.create, {
        project: w.repo,
        name: 'Teste rápido',
        from: 'develop',
        branch: null,
      }),
    ).toStrictEqual({
      ok: true,
      value: {
        id: 'teste-rapido-t1',
        kind: 'sandbox',
        project: w.repo,
        name: 'Teste rápido',
        path: join(w.copies, 'teste-rapido-t1'),
        from: 'develop',
        branch: null,
        ports: {},
        status: 'stopped',
        url: null,
        error: null,
      },
    });
    expect(w.git.worktrees).toStrictEqual([
      { path: join(w.copies, 'teste-rapido-t1'), checkout: { from: 'develop', branch: null } },
    ]);
  });

  test('[CREATE-BUS-U04] a second sandbox gets other ports, never the ones of the first', async () => {
    const w = world();
    await running(w);
    expect(
      await dispatch(w.create, { project: w.repo, name: 'Outro', from: 'main', branch: 'outro' }),
    ).toStrictEqual({
      ok: true,
      value: {
        id: 'outro-t2',
        kind: 'sandbox',
        project: w.repo,
        name: 'Outro',
        path: join(w.copies, 'outro-t2'),
        from: 'main',
        branch: 'outro',
        ports: { PORT: 20002, API_PORT: 20003 },
        status: 'preparing',
        url: 'http://localhost:20002',
        error: null,
      },
    });
  });

  test('[CREATE-BUS-U05] busy ports are skipped', async () => {
    const w = world([20000, 20001]);
    expect(
      await dispatch(w.create, {
        project: w.repo,
        name: 'Vitrine',
        from: 'main',
        branch: 'vitrine',
      }),
    ).toStrictEqual({
      ok: true,
      value: vitrine(w, { ports: { PORT: 20002, API_PORT: 20003 }, url: 'http://localhost:20002' }),
    });
  });

  test('[CREATE-BUS-U06] a base the repository does not have is refused, and nothing is created', async () => {
    const w = world();
    expect(
      await dispatch(w.create, {
        project: w.repo,
        name: 'Vitrine',
        from: 'release',
        branch: 'vitrine',
      }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'unknown-branch', message: 'A branch release não existe no repositório.' },
    });
    expect(await dispatch(w.list, {})).toStrictEqual({ ok: true, value: { sandboxes: [] } });
    expect(w.git.worktrees).toStrictEqual([]);
  });

  test('[CREATE-BUS-U07] a new branch that already exists is refused, and the folder goes away', async () => {
    const w = world();
    expect(
      await dispatch(w.create, {
        project: w.repo,
        name: 'Vitrine',
        from: 'main',
        branch: 'develop',
      }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'worktree-failed',
        message: 'A worktree não nasceu: a branch develop já existe.',
      },
    });
    expect(existsSync(join(w.copies, 'vitrine-t1'))).toBe(false);
    expect(await dispatch(w.list, {})).toStrictEqual({ ok: true, value: { sandboxes: [] } });
  });

  test('[CREATE-BUS-U08] a folder outside a repository is refused', async () => {
    const w = world();
    const loose = folder();
    expect(
      await dispatch(w.create, {
        project: loose,
        name: 'Vitrine',
        from: 'main',
        branch: 'vitrine',
      }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'not-a-repository', message: `${loose} não está num repositório git.` },
    });
  });

  test('[CREATE-BUS-U09] with an invalid recipe the sandbox is still created, failed with the reason', async () => {
    const w = world();
    writeFileSync(join(w.repo, '.verbo/sandbox.yaml'), 'version: 1\nports: []\n');
    expect(
      await dispatch(w.create, {
        project: w.repo,
        name: 'Vitrine',
        from: 'main',
        branch: 'vitrine',
      }),
    ).toStrictEqual({ ok: true, value: vitrine(w, INVALID) });
    expect(await dispatch(w.list, {})).toStrictEqual({
      ok: true,
      value: { sandboxes: [vitrine(w, INVALID)] },
    });
  });
});
