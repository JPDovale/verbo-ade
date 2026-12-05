import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock as RecordedDocker } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { ScriptedMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { CopyService } from './copy.service';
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

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-start-'));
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

/** Os sandboxes montados como no servidor (`sandboxHandlers`), com um sandbox gravado e sem portas. */
function world() {
  const project = folder();
  mkdirSync(join(project, '.verbo'));
  const disk = new FsAdapter('/');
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
  const record: SandboxRecord = {
    id: 'loja-t1',
    project,
    name: 'Loja',
    path: folder(),
    from: 'main',
    branch: 'loja',
    ports: {},
    open: null,
    prepared: false,
    created: '2026-11-26T12:00:00.000Z',
  };
  records.put(record);
  const recipe = (text: string) => writeFileSync(join(project, '.verbo/sandbox.yaml'), text);
  return {
    records,
    runs,
    supervisor,
    record,
    recipe,
    start: new StartService(prepare, launch, view, new MemoryLog()),
  };
}

const RECIPE = 'version: 1\nsetup: [pnpm install]\nrun: pnpm dev\nports:\n  - env: PORT\n';

describe('StartService', () => {
  test('[STAR0-BUS-U01] answers right away with the leased ports, and the application keeps going up', async () => {
    const { records, runs, supervisor, record, recipe, start } = world();
    recipe(RECIPE);
    expect(await start.execute('loja-t1')).toStrictEqual({
      ok: true,
      value: {
        id: 'loja-t1',
        kind: 'sandbox',
        project: record.project,
        name: 'Loja',
        path: record.path,
        from: 'main',
        branch: 'loja',
        ports: { PORT: 20000 },
        status: 'preparing',
        url: 'http://localhost:20000',
        error: null,
      },
    });
    await settle();
    expect(supervisor.spawned.map((spawned) => spawned.script)).toStrictEqual([
      'pnpm install',
      'pnpm dev',
    ]);
    expect(runs.status('loja-t1')).toBe('running');
    expect(records.get('loja-t1')).toStrictEqual({
      ok: true,
      value: { ...record, ports: { PORT: 20000 }, open: 'PORT', prepared: true },
    });
  });

  test('[STAR0-BUS-U02] a sandbox already up stays as it is, and nothing runs twice', async () => {
    const { runs, supervisor, record, recipe, start } = world();
    recipe(RECIPE);
    await start.execute('loja-t1');
    await settle();
    expect(await start.execute('loja-t1')).toStrictEqual({
      ok: true,
      value: {
        id: 'loja-t1',
        kind: 'sandbox',
        project: record.project,
        name: 'Loja',
        path: record.path,
        from: 'main',
        branch: 'loja',
        ports: { PORT: 20000 },
        status: 'running',
        health: { PORT: true },
        url: 'http://localhost:20000',
        error: null,
      },
    });
    await settle();
    expect(supervisor.spawned.map((spawned) => spawned.script)).toStrictEqual([
      'pnpm install',
      'pnpm dev',
    ]);
    expect(runs.active()).toStrictEqual(['loja-t1']);
  });

  test('[STAR0-BUS-U03] without the recipe nothing goes up', async () => {
    const { runs, supervisor, start } = world();
    expect(await start.execute('loja-t1')).toStrictEqual({
      ok: false,
      error: {
        code: 'no-recipe',
        message:
          'O projeto ainda não diz como a aplicação sobe: escreva a receita (.verbo/sandbox.yaml).',
      },
    });
    expect(supervisor.spawned).toStrictEqual([]);
    expect(runs.status('loja-t1')).toBe('stopped');
  });
});
