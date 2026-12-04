import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Recipe, SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { HealthService } from './health.service';
import { PlanService } from './plan.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-health-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Os fronts e a API, cada um com o próprio comando; a API conferida pelo /health. */
const RECIPE = [
  'version: 1',
  'ports:',
  '  - env: WEB_PORT',
  '    name: Front do aluno',
  '    open: true',
  '    run: pnpm --filter web dev',
  '  - env: ADMIN_PORT',
  '    name: Front do admin',
  '    run: pnpm --filter admin dev',
  '    health: tcp',
  '  - env: PORT',
  '    name: API',
  '    run: pnpm --filter api dev',
  '    health: /health',
  '  - env: REDIS_PORT',
  '',
].join('\n');

const RECORD: SandboxRecord = {
  id: 'loja-t1',
  project: '/repos/loja',
  name: 'Loja',
  path: '/sandboxes/loja-t1',
  from: 'main',
  branch: 'loja',
  ports: { WEB_PORT: 20000, ADMIN_PORT: 20001, PORT: 20002, REDIS_PORT: 20003 },
  open: 'WEB_PORT',
  prepared: true,
  created: '2026-11-26T12:00:00.000Z',
};

/** Uma receita com as portas dadas e o resto dado (o `run` geral, por exemplo). */
function recipeOf(ports: Recipe['ports'], rest: Partial<Recipe> = {}): Recipe {
  return {
    version: 1,
    setup: [],
    seed: [],
    ports,
    env: {},
    copy: [],
    compose: [],
    ...rest,
  };
}

/** O projeto com a receita, o sandbox dele gravado e o serviço montado como no servidor. */
function world(recipe = RECIPE) {
  const project = folder();
  mkdirSync(join(project, '.verbo'));
  writeFileSync(join(project, '.verbo/sandbox.yaml'), recipe);
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(folder()));
  const runs = new RunsRepository();
  const table = new TableMock();
  const record = { ...RECORD, project, path: folder() };
  records.put(record);
  const plans = new PlanService(new RecipesRepository(disk), disk, new YamlAdapter());
  return { project, records, runs, table, health: new HealthService(records, plans, table, runs) };
}

describe('HealthService', () => {
  test('[HEALTH-BUS-U01] checks the ports with health and the one that says the application is up, in the recipe order', () => {
    const recipe = recipeOf([
      { env: 'WEB_PORT', name: 'Front do aluno', open: true, run: 'web' },
      { env: 'ADMIN_PORT', name: 'Front do admin', run: 'admin', health: 'tcp' },
      { env: 'PORT', name: 'API', run: 'api', health: '/health' },
      { env: 'REDIS_PORT' },
    ]);
    expect(HealthService.checksOf(recipe, RECORD)).toStrictEqual([
      { variable: 'WEB_PORT', name: 'Front do aluno', port: 20000, path: null },
      { variable: 'ADMIN_PORT', name: 'Front do admin', port: 20001, path: null },
      { variable: 'PORT', name: 'API', port: 20002, path: '/health' },
    ]);
  });

  test('[HEALTH-BUS-U02] a part that is not chosen to go up is not checked, and without the open part the first chosen says it is up', () => {
    const recipe = recipeOf([
      { env: 'WEB_PORT', open: true, run: 'web' },
      { env: 'ADMIN_PORT', run: 'admin' },
      { env: 'PORT', name: 'API', run: 'api', health: '/health' },
    ]);
    expect(HealthService.checksOf(recipe, { ...RECORD, apps: ['ADMIN_PORT'] })).toStrictEqual([
      { variable: 'ADMIN_PORT', name: 'ADMIN_PORT', port: 20001, path: null },
    ]);
  });

  test('[HEALTH-BUS-U03] without any health, only the open port is checked; a port not leased yet is not', () => {
    const recipe = recipeOf([{ env: 'PORT', open: true }, { env: 'API_PORT' }], {
      run: 'pnpm dev',
    });
    expect(HealthService.checksOf(recipe, { ...RECORD, ports: {}, open: null })).toStrictEqual([]);
    const leased = { ...RECORD, ports: { PORT: 20000 }, open: 'PORT' };
    expect(HealthService.checksOf(recipe, leased)).toStrictEqual([
      { variable: 'PORT', name: 'PORT', port: 20000, path: null },
    ]);
  });

  test('[HEALTH-BUS-U04] a part with its own command goes up when chosen; a port of the general run, when there is one', () => {
    const general = recipeOf([{ env: 'PORT' }, { env: 'WEB_PORT', run: 'web' }], {
      run: 'pnpm dev',
    });
    expect(HealthService.rises(general, RECORD, 'PORT')).toBe(true);
    expect(HealthService.rises(general, RECORD, 'WEB_PORT')).toBe(true);
    expect(HealthService.rises(general, { ...RECORD, apps: [] }, 'WEB_PORT')).toBe(false);
    const parts = recipeOf([{ env: 'PORT' }, { env: 'WEB_PORT', run: 'web' }]);
    expect(HealthService.rises(parts, RECORD, 'PORT')).toBe(false);
  });

  test('[HEALTH-BUS-U05] checking now probes each port and notes on the sandbox which ones answer', async () => {
    const { runs, table, health } = world();
    runs.set('loja-t1', 'running');
    table.silent.add(20002);
    expect(await health.execute('loja-t1')).toStrictEqual({
      ok: true,
      value: [
        {
          variable: 'WEB_PORT',
          name: 'Front do aluno',
          port: 20000,
          path: null,
          healthy: true,
        },
        {
          variable: 'ADMIN_PORT',
          name: 'Front do admin',
          port: 20001,
          path: null,
          healthy: true,
        },
        { variable: 'PORT', name: 'API', port: 20002, path: '/health', healthy: false },
      ],
    });
    expect(table.probed).toStrictEqual([
      [20000, null],
      [20001, null],
      [20002, '/health'],
    ]);
    expect(runs.health('loja-t1')).toStrictEqual({
      WEB_PORT: true,
      ADMIN_PORT: true,
      PORT: false,
    });
  });

  test('[HEALTH-BUS-U06] without the recipe there is nothing to check; an unknown sandbox is the error', async () => {
    const { project, table, health } = world();
    rmSync(join(project, '.verbo/sandbox.yaml'));
    expect(await health.execute('loja-t1')).toStrictEqual({ ok: true, value: [] });
    expect(table.probed).toStrictEqual([]);
    const unknown = await health.execute('outro-t1');
    expect(unknown.ok).toBe(false);
  });
});
