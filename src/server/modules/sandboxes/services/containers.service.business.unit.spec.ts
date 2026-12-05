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
import { ContainersService } from './containers.service';
import { PlanService } from './plan.service';
import { SelectService } from './select.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-containers-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um banco, a inferência (pesada) e um worker que depende do banco. */
const COMPOSE =
  'services:\n  db:\n    image: postgres\n  inference:\n    image: model\n  worker:\n    image: worker\n    depends_on: [db]\n';

/** A receita com o compose; e a sem compose nenhum. */
const RECIPE = 'version: 1\nrun: pnpm dev\nports:\n  - env: PORT\ncompose: [compose.yaml]\n';
const BARE = 'version: 1\nrun: pnpm dev\nports:\n  - env: PORT\n';

/**
 * Um projeto com a receita (com ou sem o compose), o sandbox `busca` numa cópia com o compose (o
 * docker dele em `busca.docker`, com os serviços dados no ar) e a lista dos serviços montado como no servidor.
 */
function world(recipe = RECIPE, up: string[] = []) {
  const project = folder();
  const path = folder();
  mkdirSync(join(project, '.verbo'));
  writeFileSync(join(project, '.verbo/sandbox.yaml'), recipe);
  writeFileSync(join(path, 'compose.yaml'), COMPOSE);
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(folder()));
  const record: SandboxRecord = {
    id: 'busca',
    project,
    name: 'Busca',
    path,
    from: 'main',
    branch: 'busca',
    ports: {},
    open: null,
    prepared: true,
    created: '2026-12-01T10:00:00.000Z',
    kind: 'sandbox',
    sidecar: '/sandboxes/busca.docker',
  };
  records.put(record);
  const docker = new RecordedMock();
  docker.up['/sandboxes/busca.docker'] = up;
  const plans = new PlanService(new RecipesRepository(disk), disk, new YamlAdapter());
  return {
    select: new SelectService(records, plans),
    containers: new ContainersService(records, plans, docker),
  };
}

describe('ContainersService', () => {
  test('[CONTNR-BUS-U01] without a choice, every service of the composes is marked, and the ones up now say so', async () => {
    expect(await world(RECIPE, ['db']).containers.execute('busca')).toStrictEqual({
      ok: true,
      value: [
        { name: 'db', chosen: true, needed: false, running: true },
        { name: 'inference', chosen: true, needed: false, running: false },
        { name: 'worker', chosen: true, needed: false, running: false },
      ],
    });
  });

  test('[CONTNR-BUS-U02] with a choice, only the chosen are marked; what they depend on rises with them', async () => {
    const { select, containers } = world(RECIPE, ['inference']);
    select.execute('busca', ['worker']);
    expect(await containers.execute('busca')).toStrictEqual({
      ok: true,
      value: [
        { name: 'db', chosen: false, needed: true, running: false },
        { name: 'inference', chosen: false, needed: false, running: true },
        { name: 'worker', chosen: true, needed: false, running: false },
      ],
    });
  });

  test('[CONTNR-BUS-U03] a recipe without composes has no services', async () => {
    expect(await world(BARE).containers.execute('busca')).toStrictEqual({ ok: true, value: [] });
  });
});
