import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Recipe, SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock as RecordedDocker } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { ScriptedMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { CheckoutService } from './checkout.service';
import { CopyService } from './copy.service';
import { DiscardService } from './discard.service';
import { IsolateService } from './isolate.service';
import { LaunchService } from './launch.service';
import type { Plan } from './plan.service';
import { RemoveService } from './remove.service';
import { RunService } from './run.service';
import { StageService } from './stage.service';
import { StopService } from './stop.service';
import { ViewService } from './view.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-remove-'));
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

/**
 * Os sandboxes montados como em `sandboxHandlers`, com um sandbox de verdade (a worktree feita pelo
 * CheckoutService, na pasta dos sandboxes) gravado com uma porta. `folders` troca o provider da
 * pasta dos sandboxes na hora de apagar.
 */
async function world(
  folders: (copies: string) => DocumentsProvider = (copies) => new FsAdapter(copies),
) {
  const repo = folder();
  const copies = folder();
  const git = new FixedMock([repo]);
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
  const checkout = new CheckoutService(git, new FsAdapter(copies), new FixedClock());
  const copy = await checkout.execute({ project: repo, name: 'Loja', from: 'main', branch: null });
  const record: SandboxRecord = {
    id: 'loja-t1',
    project: repo,
    name: 'Loja',
    path: join(copies, 'loja-t1'),
    from: 'main',
    branch: null,
    ports: { PORT: 20000 },
    open: 'PORT',
    prepared: true,
    created: '2026-11-26T12:00:00.000Z',
  };
  records.put(record);
  const stop = new StopService(records, runs, new ViewService(runs), docker);
  const remove = new RemoveService(
    records,
    runs,
    new DiscardService(git, folders(copies), docker),
    stop,
  );
  return { git, records, runs, supervisor, docker, launch, record, copy, remove };
}

describe('RemoveService', () => {
  test('[REMO3-BUS-U01] the worktree, the folder, the record and the memory of the sandbox go away', async () => {
    const { git, records, runs, docker, record, copy, remove } = await world();
    runs.append('loja-t1', 'saída antiga\n');
    expect(copy).toStrictEqual({
      ok: true,
      value: { ...record, ports: {}, open: null, prepared: false },
    });
    expect(await remove.execute('loja-t1')).toStrictEqual({ ok: true, value: 'loja-t1' });
    expect(git.worktrees).toStrictEqual([]);
    expect(existsSync(record.path)).toBe(false);
    expect(records.all()).toStrictEqual({ ok: true, value: [] });
    expect(runs.log('loja-t1')).toBe('');
    expect(docker.stopped).toStrictEqual([`${record.path}.docker`]);
    expect(docker.downed).toStrictEqual([`${record.path}.docker`]);
  });

  test('[REMO3-BUS-U02] a running application is stopped before the copy goes away', async () => {
    const { runs, supervisor, launch, record, remove } = await world();
    const launched = launch.execute(record, PLAN);
    await settle();
    expect(runs.status('loja-t1')).toBe('running');
    expect(await remove.execute('loja-t1')).toStrictEqual({ ok: true, value: 'loja-t1' });
    await launched;
    expect(supervisor.spawned[0]?.stopped).toBe(true);
    expect(runs.active()).toStrictEqual([]);
  });

  test('[REMO3-BUS-U03] a copy that cannot be discarded keeps the record', async () => {
    const error = { code: 'io-failed', message: 'loja-t1: ocupado' };
    const { records, record, remove } = await world(
      (copies) => new FaultyMock(new FsAdapter(copies), { 'loja-t1': error }),
    );
    expect(await remove.execute('loja-t1')).toStrictEqual({ ok: false, error });
    expect(records.all()).toStrictEqual({ ok: true, value: [record] });
  });

  test('[REMO3-BUS-U04] an unknown sandbox is refused', async () => {
    const { git, record, remove } = await world();
    expect(await remove.execute('fantasma')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'O sandbox fantasma não existe.' },
    });
    expect(git.worktrees).toStrictEqual([
      { path: record.path, checkout: { from: 'main', branch: null } },
    ]);
  });
});
