import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Recipe, SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { DockerCliAdapter } from '../../../shared/providers/containers/adapters/docker-cli.adapter';
import type { ContainersProvider } from '../../../shared/providers/containers/containers.provider';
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
import { StageService } from './stage.service';
import { StopService } from './stop.service';
import { ViewService } from './view.service';

const roots: string[] = [];

/** O PATH do processo, de volta ao fim de cada caso (um caso põe um `docker` de mentira à frente). */
const PATH = process.env.PATH;

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-stop-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  process.env.PATH = PATH;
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

/** Um sandbox preparado, com porta, gravado, e o que o faz subir (como em `sandboxHandlers`). */
function world(docker: ContainersProvider = new RecordedDocker()) {
  const records = new RecordsRepository(new FsAdapter(folder()));
  const runs = new RunsRepository();
  const supervisor = new ScriptedMock();
  const run = new RunService(runs, supervisor, new TableMock());
  const disk = new FsAdapter('/');
  const stage = new StageService(
    new CopyService(disk, runs),
    new IsolateService(disk, new YamlAdapter(), new RecordedDocker()),
  );
  const launch = new LaunchService(records, runs, stage, run);
  const path = folder();
  // A pasta do docker do sandbox fica ao lado da cópia.
  roots.push(`${path}.docker`);
  const record: SandboxRecord = {
    id: 'loja-t1',
    project: folder(),
    name: 'Loja',
    path,
    from: 'main',
    branch: null,
    ports: { PORT: 20000 },
    open: 'PORT',
    prepared: true,
    created: '2026-11-26T12:00:00.000Z',
  };
  records.put(record);
  const stop = new StopService(records, runs, new ViewService(runs), docker);
  return { runs, supervisor, launch, record, stop };
}

/** O sandbox como a interface o vê, no estado dado. */
function seen(record: SandboxRecord, status: string, error: string | null = null) {
  return {
    id: 'loja-t1',
    kind: 'sandbox',
    project: record.project,
    name: 'Loja',
    path: record.path,
    from: 'main',
    branch: null,
    ports: { PORT: 20000 },
    status,
    url: 'http://localhost:20000',
    error,
  };
}

describe('StopService', () => {
  test('[STOP0-BUS-U01] stops the running application, and the sandbox ends stopped with its ports', async () => {
    const { runs, supervisor, launch, record, stop } = world();
    const launched = launch.execute(record, PLAN);
    await settle();
    expect(await stop.execute('loja-t1')).toStrictEqual({
      ok: true,
      value: seen(record, 'stopped'),
    });
    await launched;
    expect(supervisor.spawned[0]?.stopped).toBe(true);
    expect(runs.status('loja-t1')).toBe('stopped');
    expect(runs.active()).toStrictEqual([]);
  });

  test('[STOP0-BUS-U02] a stopped sandbox stays as it is', async () => {
    const { runs, record, stop } = world();
    expect(await stop.execute('loja-t1')).toStrictEqual({
      ok: true,
      value: seen(record, 'stopped'),
    });
    expect(runs.status('loja-t1')).toBe('stopped');
  });

  test('[STOP0-BUS-U03] a failed sandbox keeps its error', async () => {
    const { runs, record, stop } = world();
    runs.set('loja-t1', 'failed', 'A aplicação saiu com o código 1.');
    expect(await stop.execute('loja-t1')).toStrictEqual({
      ok: true,
      value: seen(record, 'failed', 'A aplicação saiu com o código 1.'),
    });
  });

  test('[STOP0-BUS-U04] a sandbox still preparing, with nothing running, is marked to stop', async () => {
    const { runs, record, stop } = world();
    runs.set('loja-t1', 'preparing');
    expect(await stop.execute('loja-t1')).toStrictEqual({
      ok: true,
      value: seen(record, 'stopping'),
    });
  });

  test('[STOP0-BUS-U05] an unknown sandbox is refused', async () => {
    const { stop } = world();
    expect(await stop.execute('fantasma')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'O sandbox fantasma não existe.' },
    });
  });

  test('[STOP0-BUS-U06] the containers the sandbox brought up stop too, even when the application was already stopped or failed', async () => {
    const docker = new RecordedDocker();
    const { runs, launch, record, stop } = world(docker);
    const launched = launch.execute(record, PLAN);
    await settle();
    await stop.execute('loja-t1');
    await launched;
    await stop.execute('loja-t1');
    runs.set('loja-t1', 'failed', 'caiu');
    await stop.execute('loja-t1');
    expect(docker.stopped).toStrictEqual([
      `${record.path}.docker`,
      `${record.path}.docker`,
      `${record.path}.docker`,
    ]);
    expect(docker.downed).toStrictEqual([]);
  });

  test('[STOP0-BUS-U07] containers that do not stop are told in the output, and the sandbox still answers', async () => {
    const fake = folder();
    writeFileSync(join(fake, 'docker'), '#!/bin/sh\nprintf boom >&2\nexit 1\n');
    chmodSync(join(fake, 'docker'), 0o755);
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    const { runs, record, stop } = world(
      new DockerCliAdapter({
        launchers: '/verbo/bin',
        runtime: 'node',
        entry: 'server.js',
        files: (root) => new FsAdapter(root),
      }),
    );
    mkdirSync(`${record.path}.docker`);
    writeFileSync(`${record.path}.docker/projects`, 'loja-loja-t1\n');
    expect(await stop.execute('loja-t1')).toStrictEqual({
      ok: true,
      value: seen(record, 'stopped'),
    });
    expect(runs.log('loja-t1')).toBe('▸ docker compose -p loja-loja-t1 stop: boom\n');
  });
});
