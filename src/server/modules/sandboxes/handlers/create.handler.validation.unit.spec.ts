import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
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

describe('CreateHandler (validation)', () => {
  test('[CREATE-VAL-U01] refuses a relative project path, and creates nothing', async () => {
    const w = world();
    expect(
      await dispatch(w.create, {
        project: 'loja',
        name: 'Vitrine',
        from: 'main',
        branch: 'vitrine',
      }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'project: Use o caminho absoluto da pasta do projeto.',
      },
    });
    expect(await dispatch(w.list, {})).toStrictEqual({ ok: true, value: { sandboxes: [] } });
  });

  test('[CREATE-VAL-U02] refuses a blank name', async () => {
    const w = world();
    expect(
      await dispatch(w.create, { project: w.repo, name: '   ', from: 'main', branch: 'vitrine' }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'name: Dê um nome ao sandbox.' },
    });
  });

  test('[CREATE-VAL-U03] refuses a base with ..', async () => {
    const w = world();
    expect(
      await dispatch(w.create, {
        project: w.repo,
        name: 'Vitrine',
        from: 'main..develop',
        branch: null,
      }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'from: Use um nome de branch do git.' },
    });
  });

  test('[CREATE-VAL-U04] refuses a new branch with spaces', async () => {
    const w = world();
    expect(
      await dispatch(w.create, {
        project: w.repo,
        name: 'Vitrine',
        from: 'main',
        branch: 'minha vitrine',
      }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'branch: Use um nome de branch do git.' },
    });
    expect(w.git.worktrees).toStrictEqual([]);
  });

  test('[CREATE-VAL-U05] refuses a name longer than 60 characters', async () => {
    const w = world();
    expect(
      await dispatch(w.create, {
        project: w.repo,
        name: 'v'.repeat(61),
        from: 'main',
        branch: 'vitrine',
      }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'name: Too big: expected string to have <=60 characters',
      },
    });
  });
});
