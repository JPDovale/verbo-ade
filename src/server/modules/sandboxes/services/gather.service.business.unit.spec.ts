import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock as RecordedDocker } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { ScriptedMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { OpenedRepository } from '../../projects/repositories/opened.repository';
import { BranchesService } from '../../projects/services/branches.service';
import { FoldersService } from '../../projects/services/folders.service';
import { LocateService } from '../../projects/services/locate.service';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { CheckoutService } from './checkout.service';
import { CompanionsService } from './companions.service';
import { CopyService } from './copy.service';
import { FollowService } from './follow.service';
import { GatherService } from './gather.service';
import { IsolateService } from './isolate.service';
import { LaunchService } from './launch.service';
import { LeaseService } from './lease.service';
import { PlanService } from './plan.service';
import { PrepareService } from './prepare.service';
import { RegisterService } from './register.service';
import { ReserveService } from './reserve.service';
import { RunService } from './run.service';
import { StageService } from './stage.service';
import { StartService } from './start.service';
import { ViewService } from './view.service';

const AT = '2026-12-08T10:00:00.000Z';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-context-'));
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

/** A receita de um repositório: sobe o `pnpm dev` na porta dada. */
function recipe(repository: string, port: string): void {
  writeFileSync(
    join(repository, '.verbo/sandbox.yaml'),
    `version: 1\nrun: pnpm dev\nports:\n  - env: ${port}\n`,
  );
}

/**
 * Um contexto: a Loja (o principal) com a API clonada ao lado e o site listado mas sem clone aqui;
 * os registros dos sandboxes e a pasta das cópias.
 */
function world() {
  const repos = folder();
  const shop = join(repos, 'loja');
  const api = join(repos, 'api');
  mkdirSync(join(shop, '.verbo'), { recursive: true });
  mkdirSync(join(api, '.verbo'), { recursive: true });
  writeFileSync(
    join(shop, '.verbo/verbo.yaml'),
    'version: 1\nname: Loja\nfolders:\n  - remote: git@github.com:ana/api.git\n    name: api\n  - remote: git@github.com:ana/web.git\n    name: web\n',
  );
  const git = new FixedMock([shop, api]);
  git.origins.set(shop, 'git@github.com:ana/loja.git');
  git.origins.set(api, 'git@github.com:ana/api.git');
  const disk = new FsAdapter('/');
  const manifests = new ManifestsRepository(disk);
  const opened = new OpenedRepository(new FsAdapter(folder()));
  const folders = new FoldersService(manifests, new LocateService(git, opened));
  const records = new RecordsRepository(new FsAdapter(folder()));
  const copies = folder();
  const clock = new FixedClock(AT);
  const register = new RegisterService(records, git, new FsAdapter(copies), clock);
  const follow = new FollowService(
    new BranchesService(git, manifests),
    new CheckoutService(git, new FsAdapter(copies), clock),
    records,
  );
  const companions = new CompanionsService(folders, records, register, follow);
  const task: SandboxRecord = {
    id: 'busca-x9',
    project: shop,
    name: 'Busca',
    path: join(copies, 'busca-x9'),
    from: 'main',
    branch: 'verbo/busca',
    ports: {},
    open: null,
    prepared: false,
    created: AT,
    kind: 'task',
    chat: 'chat-1',
  };
  records.put(task);
  const runs = new RunsRepository();
  const table = new TableMock();
  const supervisor = new ScriptedMock();
  const view = new ViewService(runs);
  const compose = new YamlAdapter();
  const plans = new PlanService(new RecipesRepository(disk), disk, compose, records);
  const lease = new LeaseService(records, table, new RecordedDocker(), new MemoryLog());
  const stage = new StageService(
    new CopyService(disk, runs),
    new IsolateService(disk, compose, new RecordedDocker()),
  );
  const start = new StartService(
    new PrepareService(records, plans, lease, runs),
    new LaunchService(records, runs, stage, new RunService(runs, supervisor, table)),
    view,
    new MemoryLog(),
  );
  const reserve = new ReserveService(plans, lease, records);
  const gather = new GatherService(start, view, companions, reserve);
  return { shop, api, records, supervisor, reserve, gather, task, ready: register.execute(shop) };
}

describe('GatherService', () => {
  test('[SBGTHS-BUS-U01] the sandbox of the primary goes up with the one of each folder, every port reserved first: each one starts with the ports of the others, named after the repository', async () => {
    const w = world();
    await w.ready;
    recipe(w.shop, 'PORT');
    recipe(w.api, 'API_PORT');
    const asked = await w.gather.execute('main-t1');
    expect(asked.ok && [asked.value.id, asked.value.ports]).toStrictEqual([
      'main-t1',
      { PORT: 20000 },
    ]);
    await settle();
    expect(
      w.supervisor.spawned.map((spawned) => [
        spawned.cwd,
        spawned.env.PORT,
        spawned.env.API_PORT,
        spawned.env.LOJA_PORT,
        spawned.env.API_API_PORT,
      ]),
    ).toStrictEqual([
      [w.api, undefined, '20001', '20000', undefined],
      [w.shop, '20000', undefined, undefined, '20001'],
    ]);
  });

  test('[SBGTHS-BUS-U02] a primary that only keeps the structure (no recipe) brings up its folders and answers with its own sandbox, stopped', async () => {
    const w = world();
    await w.ready;
    recipe(w.api, 'PORT');
    const asked = await w.gather.execute('main-t1');
    expect(asked.ok && [asked.value.id, asked.value.status]).toStrictEqual(['main-t1', 'stopped']);
    await settle();
    expect(
      w.supervisor.spawned.map((spawned) => [spawned.cwd, spawned.env.LOJA_PORT]),
    ).toStrictEqual([[w.api, undefined]]);
  });

  test('[SBGTHS-BUS-U03] a sandbox that takes no folder along goes up alone', async () => {
    const w = world();
    recipe(w.api, 'PORT');
    w.records.put({ ...w.task, project: w.api, path: w.api, id: 'api-x7', kind: 'sandbox' });
    const asked = await w.gather.execute('api-x7');
    expect(asked.ok && asked.value.ports).toStrictEqual({ PORT: 20000 });
    await settle();
    expect(w.supervisor.spawned.map((spawned) => spawned.cwd)).toStrictEqual([w.api]);
  });
});
