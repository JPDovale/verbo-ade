import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { ScriptedMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { CopyService } from '../services/copy.service';
import { IsolateService } from '../services/isolate.service';
import { LaunchService } from '../services/launch.service';
import { LeaseService } from '../services/lease.service';
import { LimitService } from '../services/limit.service';
import { PlanService } from '../services/plan.service';
import { PrepareService } from '../services/prepare.service';
import { RunService } from '../services/run.service';
import { StageService } from '../services/stage.service';
import { StartService } from '../services/start.service';
import { ViewService } from '../services/view.service';
import { WaitlistService } from '../services/waitlist.service';
import { LimitHandler } from './limit.handler';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-limit-handler-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** A pasta privada sem sandbox nenhum e o handler do limite ligado como no servidor. */
function world() {
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(folder()));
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
  const run = new RunService(runs, new ScriptedMock(), table);
  const prepare = new PrepareService(
    records,
    plans,
    new LeaseService(records, table, docker, new MemoryLog()),
    runs,
  );
  const start = new StartService(
    prepare,
    new LaunchService(records, runs, stage, run),
    view,
    new MemoryLog(),
  );
  const limit = new LimitHandler(
    new LimitService(records, new WaitlistService(records, runs, start)),
  );
  return { records, limit };
}

describe('LimitHandler (validation)', () => {
  test('[LIMITH-VAL-U01] refuses a limit below one', async () => {
    expect(await dispatch(world().limit, { project: '/repos/loja', limit: 0 })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'limit: Too small: expected number to be >=1' },
    });
  });

  test('[LIMITH-VAL-U02] refuses a limit above twenty, or not whole', async () => {
    expect(await dispatch(world().limit, { project: '/repos/loja', limit: 21 })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'limit: Too big: expected number to be <=20' },
    });
    expect(await dispatch(world().limit, { project: '/repos/loja', limit: 1.5 })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'limit: Invalid input: expected int, received number',
      },
    });
  });
});
