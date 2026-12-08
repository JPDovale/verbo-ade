import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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

describe('StopHandler', () => {
  test('[STOP-BUS-U01] stops the running application; the copy and the ports stay', async () => {
    const w = world();
    await running(w);
    expect(await dispatch(w.stop, { id: 'main-t1' })).toStrictEqual({
      ok: true,
      value: vitrine(w, { status: 'stopped' }),
    });
    expect(w.supervisor.spawned[1]?.stopped).toBe(true);
    await vi.waitFor(async () =>
      expect(await dispatch(w.list, {})).toStrictEqual({
        ok: true,
        value: { sandboxes: [vitrine(w, { status: 'stopped' })], limits: {} },
      }),
    );
    expect(await dispatch(w.log, { id: 'main-t1' })).toStrictEqual({
      ok: true,
      value: { text: '▸ pnpm install\n▸ pnpm dev\n▸ parado\n', start: 0, next: 35 },
    });
    expect(existsSync(w.repo)).toBe(true);
  });

  test('[STOP-BUS-U02] a stop in the middle of the setup halts it, and the application never runs', async () => {
    const w = world([], {});
    await dispatch(w.create, { folder: w.repo });
    await dispatch(w.stop, { id: 'main-t1' });
    await vi.waitFor(async () =>
      expect(await dispatch(w.list, {})).toStrictEqual({
        ok: true,
        value: { sandboxes: [vitrine(w, { status: 'stopped' })], limits: {} },
      }),
    );
    expect(w.supervisor.spawned.map((run) => [run.script, run.stopped])).toStrictEqual([
      ['pnpm install', true],
    ]);
  });

  test('[STOP-BUS-U03] a stopped sandbox stays as it is', async () => {
    const w = world();
    rmSync(join(w.repo, '.verbo/sandbox.yaml'));
    await dispatch(w.create, { folder: w.repo });
    expect(await dispatch(w.stop, { id: 'main-t1' })).toStrictEqual({
      ok: true,
      value: vitrine(w, { ports: {}, status: 'stopped', url: null }),
    });
  });

  test('[STOP-BUS-U04] a failed sandbox stays failed, with its error', async () => {
    const w = world();
    await running(w);
    w.supervisor.spawned[1]?.finish(137);
    const failed = vitrine(w, { status: 'failed', error: 'A aplicação saiu com o código 137.' });
    await vi.waitFor(async () =>
      expect(await dispatch(w.list, {})).toStrictEqual({
        ok: true,
        value: { sandboxes: [failed], limits: {} },
      }),
    );
    expect(await dispatch(w.stop, { id: 'main-t1' })).toStrictEqual({ ok: true, value: failed });
  });

  test('[STOP-BUS-U05] a sandbox that does not exist is refused', async () => {
    expect(await dispatch(world().stop, { id: 'fantasma-t9' })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'O sandbox fantasma-t9 não existe.' },
    });
  });
});
