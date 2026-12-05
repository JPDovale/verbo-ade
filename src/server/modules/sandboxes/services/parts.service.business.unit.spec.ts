import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { AppsService } from './apps.service';
import { ChoiceService } from './choice.service';
import { ChooseAppsService } from './choose-apps.service';
import { ContainersService } from './containers.service';
import { PartsService } from './parts.service';
import { PlanService } from './plan.service';
import { SelectService } from './select.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-parts-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/**
 * Um projeto com a receita (a API no run, o front com comando próprio) e o compose (o banco e um
 * worker que depende dele), o sandbox `loja` na pasta dele (o banco no ar) e o que lista e o que
 * escolhe montados como no servidor.
 */
function world() {
  const project = folder();
  mkdirSync(join(project, '.verbo'));
  writeFileSync(
    join(project, '.verbo/sandbox.yaml'),
    'version: 1\nrun: pnpm api\nports:\n  - env: PORT\n  - env: WEB_PORT\n    name: Loja\n    run: pnpm web\ncompose: [compose.yaml]\n',
  );
  writeFileSync(
    join(project, 'compose.yaml'),
    'services:\n  db:\n    image: postgres\n  worker:\n    image: worker\n    depends_on: [db]\n',
  );
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(folder()));
  const record: SandboxRecord = {
    id: 'loja',
    project,
    name: 'Loja',
    path: project,
    from: 'main',
    branch: 'main',
    ports: {},
    open: null,
    prepared: true,
    created: '2026-12-01T10:00:00.000Z',
    kind: 'sandbox',
    sidecar: '/sandboxes/loja.docker',
  };
  records.put(record);
  const docker = new RecordedMock();
  docker.up['/sandboxes/loja.docker'] = ['db'];
  const plans = new PlanService(new RecipesRepository(disk), disk, new YamlAdapter());
  return {
    record,
    parts: new PartsService(
      new ContainersService(records, plans, docker),
      new AppsService(records, plans),
    ),
    choice: new ChoiceService(
      new SelectService(records, plans),
      new ChooseAppsService(records, plans),
    ),
  };
}

describe('PartsService', () => {
  test('[PARTSV-BUS-U01] lists the services of the composes and the ports with a command, as they will go up next', async () => {
    const { parts, choice } = world();
    choice.execute('loja', { services: ['worker'], apps: [] });
    expect(await parts.execute('loja')).toStrictEqual({
      ok: true,
      value: {
        containers: [
          { name: 'db', chosen: false, needed: true, running: true },
          { name: 'worker', chosen: true, needed: false, running: false },
        ],
        apps: [{ env: 'WEB_PORT', name: 'Loja', chosen: false }],
      },
    });
  });

  test('[PARTSV-BUS-U02] an unknown sandbox is an error', async () => {
    const answer = await world().parts.execute('outro');
    expect(answer.ok).toBe(false);
  });
});
