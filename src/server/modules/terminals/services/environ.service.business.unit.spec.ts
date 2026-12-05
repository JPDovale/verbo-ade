import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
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
import { OpenService } from './open.service';
import { EnvironService } from './environ.service';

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

describe('EnvironService', () => {
  test('[SENVI-BUS-U01] without a recipe, the shell gets the environment of the server alone', () => {
    const w = world();
    const record = w.records.get('loja');
    expect(record.ok && w.environ.execute(record.value)).toStrictEqual({ ok: true, value: {} });
  });

  test('[SENVI-BUS-U02] with a recipe, the shell gets the ports of the sandbox and its variables', () => {
    const w = world();
    mkdirSync(join(w.repo, '.verbo'));
    writeFileSync(
      join(w.repo, '.verbo/sandbox.yaml'),
      'version: 1\nrun: pnpm dev\nports:\n  - env: PORT\nenv:\n  APP_URL: http://localhost:${PORT}\n',
    );
    const record = w.records.get('loja');
    expect(record.ok && w.environ.execute(record.value)).toStrictEqual({
      ok: true,
      value: {
        APP_URL: 'http://localhost:20001',
        PORT: '20001',
        SANDBOX_ID: 'loja',
        SANDBOX_NAME: 'loja',
        COMPOSE_PROJECT_NAME: 'verbo-loja',
      },
    });
  });
});
