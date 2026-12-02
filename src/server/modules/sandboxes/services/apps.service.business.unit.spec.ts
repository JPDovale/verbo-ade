import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { PlanService } from './plan.service';
import { AppsService } from './apps.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-apps-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** A receita com a API no run e os dois fronts com comando próprio. */
const RECIPE =
  'version: 1\nrun: pnpm api\nports:\n  - env: PORT\n  - env: WEB_PORT\n    name: Loja\n    run: pnpm web\n  - env: ADMIN_PORT\n    run: pnpm admin\n';

/** Um projeto com a receita dada e o sandbox `busca` dele, gravado (com o que mais vier, a escolha). */
function world(recipe = RECIPE, extra: Partial<SandboxRecord> = {}) {
  const project = folder();
  mkdirSync(join(project, '.verbo'));
  writeFileSync(join(project, '.verbo/sandbox.yaml'), recipe);
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(folder()));
  const record: SandboxRecord = {
    id: 'busca',
    project,
    name: 'Busca',
    path: folder(),
    from: 'main',
    branch: 'busca',
    ports: {},
    open: null,
    prepared: true,
    created: '2026-12-01T10:00:00.000Z',
    kind: 'sandbox',
    ...extra,
  };
  records.put(record);
  const plans = new PlanService(new RecipesRepository(disk), disk, new YamlAdapter());
  return { record, records, service: new AppsService(records, plans) };
}

describe('AppsService', () => {
  test('[APPSVC-BUS-U01] lists the ports with a command of their own, all chosen when there is no choice', () => {
    const { service } = world();
    expect(service.execute('busca')).toStrictEqual({
      ok: true,
      value: [
        { env: 'WEB_PORT', name: 'Loja', chosen: true },
        { env: 'ADMIN_PORT', name: 'ADMIN_PORT', chosen: true },
      ],
    });
  });

  test('[APPSVC-BUS-U02] with a choice, only the chosen ones are checked', () => {
    const { service } = world(RECIPE, { apps: ['ADMIN_PORT'] });
    expect(service.execute('busca')).toStrictEqual({
      ok: true,
      value: [
        { env: 'WEB_PORT', name: 'Loja', chosen: false },
        { env: 'ADMIN_PORT', name: 'ADMIN_PORT', chosen: true },
      ],
    });
  });
});
