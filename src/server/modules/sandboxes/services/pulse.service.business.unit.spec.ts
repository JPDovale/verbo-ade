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
import { HealthService } from './health.service';
import { PlanService } from './plan.service';
import { PulseService } from './pulse.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-pulse-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const RECIPE = 'version: 1\nrun: pnpm dev\nports:\n  - env: PORT\n    open: true\n';

/** Dois sandboxes do mesmo projeto (com a receita), nas portas dadas, e o serviço montado. */
function world() {
  const project = folder();
  mkdirSync(join(project, '.verbo'));
  writeFileSync(join(project, '.verbo/sandbox.yaml'), RECIPE);
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(folder()));
  const runs = new RunsRepository();
  const table = new TableMock();
  const record = (id: string, port: number): SandboxRecord => ({
    id,
    project,
    name: id,
    path: folder(),
    from: 'main',
    branch: id,
    ports: { PORT: port },
    open: 'PORT',
    prepared: true,
    created: '2026-11-26T12:00:00.000Z',
  });
  records.put(record('no-ar', 20000));
  records.put(record('subindo', 20001));
  const plans = new PlanService(new RecipesRepository(disk), disk, new YamlAdapter());
  const health = new HealthService(records, plans, table, runs);
  return { runs, table, records, record, pulse: new PulseService(runs, records, health) };
}

describe('PulseService', () => {
  test('[PULSE-BUS-U01] checks only the sandboxes that are up, and notes a service that stopped answering', async () => {
    const { runs, table, pulse } = world();
    runs.set('no-ar', 'running');
    runs.set('subindo', 'starting');
    table.silent.add(20000);
    expect(await pulse.execute()).toStrictEqual({ ok: true, value: ['no-ar'] });
    expect(table.probed).toStrictEqual([[20000, null]]);
    expect(runs.health('no-ar')).toStrictEqual({ PORT: false });
    table.silent.delete(20000);
    await pulse.execute();
    expect(runs.health('no-ar')).toStrictEqual({ PORT: true });
  });

  test('[PULSE-BUS-U02] with nothing up, nothing is checked', async () => {
    const { table, pulse } = world();
    expect(await pulse.execute()).toStrictEqual({ ok: true, value: [] });
    expect(table.probed).toStrictEqual([]);
  });

  test('[PULSE-BUS-U03] a test slot that is up is left to its batteries', async () => {
    const { runs, records, record, table, pulse } = world();
    records.put({ ...record('vaga', 20002), kind: 'slot' });
    runs.set('vaga', 'running');
    expect(await pulse.execute()).toStrictEqual({ ok: true, value: [] });
    expect(table.probed).toStrictEqual([]);
  });
});
