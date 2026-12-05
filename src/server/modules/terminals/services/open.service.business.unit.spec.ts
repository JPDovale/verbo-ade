import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock as RecordedDocker } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock } from '../../../shared/providers/terminal/mocks/scripted.mock';
import { RecipesRepository } from '../../../modules/sandboxes/repositories/recipes.repository';
import { RecordsRepository } from '../../../modules/sandboxes/repositories/records.repository';
import { RunsRepository } from '../../../modules/sandboxes/repositories/runs.repository';
import { CopyService } from '../../../modules/sandboxes/services/copy.service';
import { IsolateService } from '../../../modules/sandboxes/services/isolate.service';
import { PlanService } from '../../../modules/sandboxes/services/plan.service';
import { StageService } from '../../../modules/sandboxes/services/stage.service';
import { SessionsRepository } from '../repositories/sessions.repository';
import { EnvironService } from './environ.service';
import { OpenService } from './open.service';

const roots: string[] = [];

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-terminals-'));
  roots.push(dir);
  return dir;
}

/** Um projeto com um sandbox `loja` (sem receita) e os dublês do servidor. */
function world() {
  const repo = folder();
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(folder()));
  records.put({
    id: 'loja',
    project: repo,
    name: 'loja',
    path: repo,
    from: 'main',
    branch: 'main',
    ports: { PORT: 20001 },
    open: null,
    prepared: false,
    created: '2026-11-26T12:00:00.000Z',
  });
  const clock = new FixedClock();
  const shells = new ScriptedMock();
  const sessions = new SessionsRepository(clock);
  const stage = new StageService(
    new CopyService(disk, new RunsRepository()),
    new IsolateService(disk, new YamlAdapter(), new RecordedDocker()),
  );
  const plans = new PlanService(new RecipesRepository(disk), disk, new YamlAdapter());
  const environ = new EnvironService(plans, stage);
  const open = new OpenService(records, environ, shells, sessions);
  return { repo, records, clock, shells, sessions, environ, open };
}

describe('OpenService', () => {
  test('[SOPEN-BUS-U01] opens a shell in the folder of the sandbox, of the size asked, numbered in it', () => {
    const w = world();
    expect(w.open.execute('loja', { cols: 80, rows: 24 })).toStrictEqual({
      ok: true,
      value: { id: 'term-t1', sandbox: 'loja', number: 1, exited: false },
    });
    expect(w.open.execute('loja', { cols: 80, rows: 24 })).toStrictEqual({
      ok: true,
      value: { id: 'term-t2', sandbox: 'loja', number: 2, exited: false },
    });
    expect(w.shells.opened.map((shell) => [shell.cwd, shell.sizes])).toStrictEqual([
      [w.repo, [{ cols: 80, rows: 24 }]],
      [w.repo, [{ cols: 80, rows: 24 }]],
    ]);
  });

  test('[SOPEN-BUS-U02] a sandbox that does not exist opens nothing', () => {
    const w = world();
    const opened = w.open.execute('sumiu', { cols: 80, rows: 24 });
    expect([opened.ok, w.shells.opened.length]).toStrictEqual([false, 0]);
  });
});
