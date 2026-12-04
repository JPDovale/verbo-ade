import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { GlanceService } from './glance.service';
import { HealthService } from './health.service';
import { LookService } from './look.service';
import { PlanService } from './plan.service';
import { ViewService } from './view.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-glance-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const RECIPE = [
  'version: 1',
  'run: pnpm dev',
  'ports:',
  '  - env: WEB_PORT',
  '    open: true',
  '  - env: PORT',
  '    name: API',
  '    health: /health',
  '',
].join('\n');

/** Um sandbox gravado na pasta dele, com a receita do projeto, e o serviço montado. */
function world() {
  const project = folder();
  mkdirSync(join(project, '.verbo'));
  writeFileSync(join(project, '.verbo/sandbox.yaml'), RECIPE);
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(folder()));
  const runs = new RunsRepository();
  const table = new TableMock();
  const record: SandboxRecord = {
    id: 'loja-t1',
    project,
    name: 'Loja',
    path: folder(),
    from: 'main',
    branch: 'loja',
    ports: { WEB_PORT: 20000, PORT: 20001 },
    open: 'WEB_PORT',
    prepared: true,
    created: '2026-11-26T12:00:00.000Z',
  };
  records.put(record);
  const plans = new PlanService(new RecipesRepository(disk), disk, new YamlAdapter());
  const look = new LookService(records, runs, new ViewService(runs), plans);
  const glance = new GlanceService(look, new HealthService(records, plans, table, runs));
  return { record, runs, table, look, glance };
}

describe('GlanceService', () => {
  test('[GLANCE-BUS-U01] up, the sandbox comes with each checked port probed now', async () => {
    const { record, runs, table, look, glance } = world();
    runs.set('loja-t1', 'running');
    table.silent.add(20001);
    // O sandbox vem como estava ao olhar, antes da conferência.
    const before = look.execute(record.path);
    const seen = await glance.execute(record.path);
    expect(seen).toStrictEqual({
      look: before,
      health: [
        { variable: 'WEB_PORT', name: 'WEB_PORT', port: 20000, path: null, healthy: true },
        { variable: 'PORT', name: 'API', port: 20001, path: '/health', healthy: false },
      ],
    });
  });

  test('[GLANCE-BUS-U02] stopped or in the queue, nothing is probed', async () => {
    const { record, runs, table, glance } = world();
    expect((await glance.execute(record.path))?.health).toStrictEqual([]);
    runs.set('loja-t1', 'queued');
    expect((await glance.execute(record.path))?.health).toStrictEqual([]);
    expect(table.probed).toStrictEqual([]);
  });

  test('[GLANCE-BUS-U03] a folder of no sandbox gives nothing', async () => {
    const { glance } = world();
    expect(await glance.execute('/copias/outra')).toBe(null);
  });
});
