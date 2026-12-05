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
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { CopyService } from './copy.service';
import { IsolateService } from './isolate.service';
import { LaunchService } from './launch.service';
import { LeaseService } from './lease.service';
import { LimitService } from './limit.service';
import { PlanService } from './plan.service';
import { PrepareService } from './prepare.service';
import { RunService } from './run.service';
import { StageService } from './stage.service';
import { StartService } from './start.service';
import { StopService } from './stop.service';
import { ViewService } from './view.service';
import { FreedService } from './freed.service';
import { WaitlistService } from './waitlist.service';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-waitlist-'));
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
  const freed = new FreedService(records, waitlist);
  runs.watch((id, status) => void freed.execute(id, status));
  const stop = new StopService(records, runs, view, docker);
  return {
    project,
    records,
    runs,
    start,
    stop,
    waitlist,
    limit: new LimitService(records, waitlist),
  };
}

describe('WaitlistService', () => {
  test('[WAITL-BUS-U01] past the limit of the project a sandbox waits in the queue, and goes up when one stops', async () => {
    const { project, records, runs, start, stop } = world();
    records.setLimit(project, 1);
    await start.execute('a');
    expect((await start.execute('b')).ok && runs.status('b')).toBe('queued');
    expect((await start.execute('c')).ok && runs.status('c')).toBe('queued');
    await stop.execute('a');
    await settle();
    expect([runs.status('a'), runs.status('b'), runs.status('c')]).toStrictEqual([
      'stopped',
      'running',
      'queued',
    ]);
  });

  test('[WAITL-BUS-U02] stopping a sandbox in the queue only takes it out of it', async () => {
    const { project, records, runs, start, stop } = world();
    records.setLimit(project, 1);
    await start.execute('a');
    await start.execute('b');
    await stop.execute('b');
    await settle();
    expect([runs.status('a'), runs.status('b')]).toStrictEqual(['running', 'stopped']);
    expect(runs.waiting()).toStrictEqual([]);
  });

  test('[WAITL-BUS-U03] a bigger limit takes the ones in the queue up at once, in the order they came', async () => {
    const { project, records, runs, start, limit } = world();
    records.setLimit(project, 1);
    await start.execute('a');
    await start.execute('c');
    await start.execute('b');
    expect(await limit.execute(project, 2)).toStrictEqual({ ok: true, value: 2 });
    expect([runs.status('c'), runs.status('b')]).toStrictEqual(['running', 'queued']);
    expect(await limit.execute(project, null)).toStrictEqual({ ok: true, value: null });
    expect(runs.status('b')).toBe('running');
  });

  test('[WAITL-BUS-U04] the queue of another project stays as it is', async () => {
    const { project, records, runs, start, waitlist } = world();
    records.setLimit(project, 1);
    await start.execute('a');
    await start.execute('b');
    expect(await waitlist.execute('/repos/outro')).toStrictEqual({ ok: true, value: [] });
    expect(runs.status('b')).toBe('queued');
  });
});
