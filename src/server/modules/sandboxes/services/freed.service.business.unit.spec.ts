import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { ScriptedMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { LimitsRepository } from '../../machine/repositories/limits.repository';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { CopyService } from './copy.service';
import { IsolateService } from './isolate.service';
import { LaunchService } from './launch.service';
import { LeaseService } from './lease.service';
import { FreedService } from './freed.service';
import { PlanService } from './plan.service';
import { PrepareService } from './prepare.service';
import { RunService } from './run.service';
import { StageService } from './stage.service';
import { StartService } from './start.service';
import { ViewService } from './view.service';
import { WaitlistService } from './waitlist.service';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-freed-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um sandbox já preparado do projeto, na pasta dada (com a pasta do docker à parte). */
function sandboxOf(project: string, id: string, path: string, sidecar: string): SandboxRecord {
  return {
    id,
    project,
    name: id,
    path,
    from: 'main',
    branch: id,
    ports: {},
    open: null,
    prepared: true,
    created: '2026-12-01T10:00:00.000Z',
    kind: 'sandbox',
    sidecar,
  };
}

/**
 * Um projeto com a receita (já preparado: só o `pnpm dev`, que roda até alguém parar), três
 * sandboxes nas pastas `a`, `b` e `c`, e a subida, a parada, a fila e o limite montados como no
 * servidor, já ouvindo as trocas de estado.
 */
function world() {
  const project = folder();
  mkdirSync(join(project, '.verbo'));
  writeFileSync(
    join(project, '.verbo/sandbox.yaml'),
    'version: 1\nrun: pnpm dev\nports:\n  - env: PORT\n',
  );
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(folder()));
  records.put(sandboxOf(project, 'a', folder(), folder()));
  records.put(sandboxOf(project, 'b', folder(), folder()));
  records.put(sandboxOf(project, 'c', folder(), folder()));
  const runs = new RunsRepository();
  const view = new ViewService(runs);
  const table = new TableMock();
  const compose = new YamlAdapter();
  const docker = new RecordedMock();
  const plans = new PlanService(new RecipesRepository(disk), disk, compose);
  const stage = new StageService(
    new CopyService(disk, runs),
    new IsolateService(disk, compose, docker),
  );
  const supervisor = new ScriptedMock();
  const launch = new LaunchService(records, runs, stage, new RunService(runs, supervisor, table));
  const prepare = new PrepareService(
    records,
    plans,
    new LeaseService(records, table, docker, new MemoryLog()),
    runs,
  );
  const start = new StartService(prepare, launch, view, new MemoryLog());
  const waitlist = new WaitlistService(records, runs, start);
  return {
    project,
    records,
    runs,
    start,
    freed: new FreedService(records, waitlist),
  };
}

/** Um projeto com a receita já preparada (só o `pnpm dev`, que roda até alguém parar). */
function projectOf(): string {
  const project = folder();
  mkdirSync(join(project, '.verbo'));
  writeFileSync(
    join(project, '.verbo/sandbox.yaml'),
    'version: 1\nrun: pnpm dev\nports:\n  - env: PORT\n',
  );
  return project;
}

/**
 * Dois projetos, com o sandbox `a` e a vaga de testes `vaga` num e o sandbox `z` no outro, e a
 * subida e a fila montadas como no servidor, com o limite de sandboxes da máquina dado.
 */
function machineWorld(sandboxes: number) {
  const project = projectOf();
  const other = projectOf();
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(folder()));
  records.put(sandboxOf(project, 'a', folder(), folder()));
  records.put({ ...sandboxOf(project, 'vaga', folder(), folder()), kind: 'slot' });
  records.put(sandboxOf(other, 'z', folder(), folder()));
  const limits = new LimitsRepository(new FsAdapter(folder()));
  limits.write({ tests: null, sandboxes, commands: null });
  const runs = new RunsRepository();
  const view = new ViewService(runs);
  const table = new TableMock();
  const compose = new YamlAdapter();
  const docker = new RecordedMock();
  const stage = new StageService(
    new CopyService(disk, runs),
    new IsolateService(disk, compose, docker),
  );
  const launch = new LaunchService(
    records,
    runs,
    stage,
    new RunService(runs, new ScriptedMock(), table),
  );
  const prepare = new PrepareService(
    records,
    new PlanService(new RecipesRepository(disk), disk, compose),
    new LeaseService(records, table, docker, new MemoryLog()),
    runs,
  );
  const start = new StartService(prepare, launch, view, new MemoryLog());
  const waitlist = new WaitlistService(records, runs, start);
  runs.readMachine(() => limits.limit('sandboxes'));
  return { runs, start, freed: new FreedService(records, waitlist) };
}

describe('FreedService', () => {
  test('[FREED-BUS-U01] a sandbox that stopped or failed opens its place to the first in the queue', async () => {
    const { project, records, runs, start, freed } = world();
    records.setLimit(project, 1);
    await start.execute('a');
    await start.execute('b');
    await start.execute('c');
    runs.set('a', 'failed', 'caiu');
    expect(await freed.execute('a', 'failed')).toStrictEqual({ ok: true, value: ['b'] });
    expect([runs.status('b'), runs.status('c')]).toStrictEqual(['running', 'queued']);
  });

  test('[FREED-BUS-U02] a sandbox going up opens nothing', async () => {
    const { project, records, runs, start, freed } = world();
    records.setLimit(project, 1);
    await start.execute('a');
    await start.execute('b');
    expect(await freed.execute('a', 'running')).toStrictEqual({ ok: true, value: [] });
    expect(runs.status('b')).toBe('queued');
  });

  test('[FREED-BUS-U04] a test slot that stops opens nothing: it does not hold a place in the limit', async () => {
    const { project, records, runs, start, freed } = world();
    records.put({ ...sandboxOf(project, 'vaga', folder(), folder()), kind: 'slot' });
    records.setLimit(project, 1);
    await start.execute('a');
    await start.execute('b');
    runs.set('a', 'stopped');
    expect(await freed.execute('vaga', 'stopped')).toStrictEqual({ ok: true, value: [] });
    expect(runs.status('b')).toBe('queued');
  });

  test('[FREED-BUS-U03] a sandbox that does not exist is refused', async () => {
    expect(await world().freed.execute('outro', 'stopped')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'O sandbox outro não existe.' },
    });
  });

  test('[FREED-BUS-U05] with the limit of the machine, a sandbox that stops opens its place to the one waiting in another project', async () => {
    const { runs, start, freed } = machineWorld(1);
    await start.execute('a');
    await start.execute('z');
    expect([runs.status('z'), runs.reason('z')]).toStrictEqual(['queued', 'machine']);
    runs.set('a', 'stopped');
    expect(await freed.execute('a', 'stopped')).toStrictEqual({ ok: true, value: ['z'] });
    expect(runs.status('z')).toBe('running');
  });

  test('[FREED-BUS-U06] a test slot that stops opens no place of the machine', async () => {
    const { runs, start, freed } = machineWorld(1);
    await start.execute('a');
    await start.execute('z');
    runs.set('vaga', 'stopped');
    expect(await freed.execute('vaga', 'stopped')).toStrictEqual({ ok: true, value: [] });
    expect(runs.status('z')).toBe('queued');
  });
});
