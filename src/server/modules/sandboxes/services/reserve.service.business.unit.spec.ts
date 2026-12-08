import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock as RecordedDocker } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { LeaseService } from './lease.service';
import { PlanService } from './plan.service';
import { ReserveService } from './reserve.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-reserve-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um repositório com a `.verbo`, o sandbox da raiz dele (sem portas) e a reserva ligada. */
function world() {
  const repo = folder();
  mkdirSync(join(repo, '.verbo'));
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(folder()));
  const record: SandboxRecord = {
    id: 'api-x7',
    project: repo,
    name: 'main',
    path: repo,
    from: 'main',
    branch: 'main',
    ports: {},
    open: null,
    prepared: false,
    created: '2026-12-08T10:00:00.000Z',
    kind: 'sandbox',
  };
  records.put(record);
  const plans = new PlanService(new RecipesRepository(disk), disk, new YamlAdapter(), records);
  const lease = new LeaseService(records, new TableMock(), new RecordedDocker(), new MemoryLog());
  const recipe = (text: string) => writeFileSync(join(repo, '.verbo/sandbox.yaml'), text);
  return { records, record, recipe, reserve: new ReserveService(plans, lease, records) };
}

describe('ReserveService', () => {
  test('[SBRSVS-BUS-U01] the ports of the plan are reserved and recorded without anything going up; without a recipe, nothing to reserve', async () => {
    const { records, record, recipe, reserve } = world();
    expect(await reserve.execute('api-x7')).toStrictEqual({ ok: true, value: record });
    recipe('version: 1\nrun: pnpm dev\nports:\n  - env: PORT\n');
    const reserved = { ...record, ports: { PORT: 20000 }, open: 'PORT' };
    expect(await reserve.execute('api-x7')).toStrictEqual({ ok: true, value: reserved });
    expect(records.get('api-x7')).toStrictEqual({ ok: true, value: reserved });
  });
});
