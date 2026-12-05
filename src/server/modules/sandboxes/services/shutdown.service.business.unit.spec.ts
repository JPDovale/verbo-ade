import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Recipe, SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock as RecordedDocker } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { ScriptedMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { CopyService } from './copy.service';
import { IsolateService } from './isolate.service';
import { LaunchService } from './launch.service';
import type { Plan } from './plan.service';
import { RunService } from './run.service';
import { ShutdownService } from './shutdown.service';
import { StageService } from './stage.service';
import { StopService } from './stop.service';
import { ViewService } from './view.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-shutdown-'));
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

const RECIPE: Recipe = {
  version: 1,
  setup: [],
  seed: [],
  run: 'pnpm dev',
  ports: [{ env: 'PORT' }],
  env: {},
  copy: [],
  compose: [],
};

const PLAN: Plan = {
  recipe: RECIPE,
  wanted: [{ name: 'PORT', usual: null }],
  open: 'PORT',
  composes: [],
};

function world() {
  const records = new RecordsRepository(new FsAdapter(folder()));
  const runs = new RunsRepository();
  const supervisor = new ScriptedMock();
  const run = new RunService(runs, supervisor, new TableMock());
  const disk = new FsAdapter('/');
  const docker = new RecordedDocker();
  const stage = new StageService(
    new CopyService(disk, runs),
    new IsolateService(disk, new YamlAdapter(), docker),
  );
  const launch = new LaunchService(records, runs, stage, run);
  const shutdown = new ShutdownService(
    runs,
    records,
    new StopService(records, runs, new ViewService(runs), docker),
  );
  /** Um sandbox preparado e gravado, com a porta dada. */
  const sandbox = (id: string, port: number): SandboxRecord => {
    const record: SandboxRecord = {
      id,
      project: folder(),
      name: id,
      path: folder(),
      from: 'main',
      branch: null,
      ports: { PORT: port },
      open: 'PORT',
      prepared: true,
      created: '2026-11-26T12:00:00.000Z',
    };
    records.put(record);
    return record;
  };
  return { records, runs, supervisor, docker, launch, shutdown, sandbox };
}

describe('ShutdownService', () => {
  test('[SHUTDO-BUS-U01] every sandbox with something running is stopped, and the others are left alone', async () => {
    const { runs, supervisor, docker, launch, shutdown, sandbox } = world();
    const a = sandbox('a', 20000);
    const b = sandbox('b', 20001);
    const first = launch.execute(a, PLAN);
    const second = launch.execute(b, PLAN);
    sandbox('c', 20002);
    runs.set('c', 'failed', 'caiu');
    await settle();
    expect(await shutdown.execute()).toStrictEqual({ ok: true, value: ['a', 'b'] });
    await Promise.all([first, second]);
    expect(supervisor.spawned.map((spawned) => spawned.stopped)).toStrictEqual([true, true]);
    expect(runs.status('a')).toBe('stopped');
    expect(runs.status('b')).toBe('stopped');
    expect(runs.status('c')).toBe('failed');
    expect(runs.active()).toStrictEqual([]);
    expect(docker.stopped).toStrictEqual([`${a.path}.docker`, `${b.path}.docker`]);
  });

  test('[SHUTDO-BUS-U02] with nothing running there is nothing to stop', async () => {
    const { shutdown } = world();
    expect(await shutdown.execute()).toStrictEqual({ ok: true, value: [] });
  });

  test('[SHUTDO-BUS-U03] a test slot with something running is left to the test queue', async () => {
    const { records, runs, shutdown, sandbox } = world();
    records.put({ ...sandbox('vaga', 20003), kind: 'slot' });
    runs.set('vaga', 'running');
    expect(await shutdown.execute()).toStrictEqual({ ok: true, value: [] });
    expect(runs.status('vaga')).toBe('running');
  });
});
