import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { AppsService } from '../services/apps.service';
import { ChoiceService } from '../services/choice.service';
import { ChooseAppsService } from '../services/choose-apps.service';
import { ContainersService } from '../services/containers.service';
import { HaltService } from '../services/halt.service';
import { PartsService } from '../services/parts.service';
import { PlanService } from '../services/plan.service';
import { SelectService } from '../services/select.service';
import { ContainersHandler } from './containers.handler';
import { HaltHandler } from './halt.handler';
import { SelectHandler } from './select.handler';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-select-handler-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/**
 * Um projeto com a receita e o compose (o banco e um worker que depende dele), o sandbox `loja` na
 * pasta dele (o banco no ar) e os handlers dos containers ligados como no servidor.
 */
function world() {
  const project = folder();
  mkdirSync(join(project, '.verbo'));
  writeFileSync(
    join(project, '.verbo/sandbox.yaml'),
    'version: 1\nrun: pnpm dev\nports:\n  - env: PORT\n  - env: WEB_PORT\n    run: pnpm web\ncompose: [compose.yaml]\n',
  );
  writeFileSync(
    join(project, 'compose.yaml'),
    'services:\n  db:\n    image: postgres\n  worker:\n    image: worker\n    depends_on: [db]\n',
  );
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(folder()));
  records.put({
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
  });
  const docker = new RecordedMock();
  docker.up['/sandboxes/loja.docker'] = ['db'];
  const plans = new PlanService(new RecipesRepository(disk), disk, new YamlAdapter());
  return {
    docker,
    containers: new ContainersHandler(
      new PartsService(
        new ContainersService(records, plans, docker),
        new AppsService(records, plans),
      ),
    ),
    select: new SelectHandler(
      new ChoiceService(new SelectService(records, plans), new ChooseAppsService(records, plans)),
    ),
    halt: new HaltHandler(new HaltService(records, docker)),
  };
}

describe('SelectHandler', () => {
  test('[SELCTH-BUS-U01] saves the services for the next start and answers with the choice; all of them is no choice', async () => {
    const { select, containers } = world();
    expect(await dispatch(select, { id: 'loja', services: ['worker'] })).toStrictEqual({
      ok: true,
      value: { id: 'loja', services: ['worker'], apps: null },
    });
    expect(await dispatch(containers, { id: 'loja' })).toStrictEqual({
      ok: true,
      value: {
        containers: [
          { name: 'db', chosen: false, needed: true, running: true },
          { name: 'worker', chosen: true, needed: false, running: false },
        ],
        apps: [{ env: 'WEB_PORT', name: 'WEB_PORT', chosen: true }],
      },
    });
    expect(await dispatch(select, { id: 'loja', services: ['db', 'worker'] })).toStrictEqual({
      ok: true,
      value: { id: 'loja', services: null, apps: null },
    });
  });

  test('[SELCTH-BUS-U02] saves the ports with a command for the next start, keeping the services as they were', async () => {
    const { select } = world();
    await dispatch(select, { id: 'loja', services: ['worker'] });
    expect(await dispatch(select, { id: 'loja', apps: [] })).toStrictEqual({
      ok: true,
      value: { id: 'loja', services: ['worker'], apps: [] },
    });
    expect(await dispatch(select, { id: 'loja', apps: ['PORT'] })).toStrictEqual({
      ok: false,
      error: {
        code: 'unknown-app',
        message: 'PORT: não é uma porta com comando próprio. As que têm: WEB_PORT.',
      },
    });
  });
});
