import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { LimitsRepository } from '../../machine/repositories/limits.repository';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { LeaseService } from './lease.service';
import { PlanService } from './plan.service';
import { PrepareService } from './prepare.service';

import { RecordedMock as RecordedDocker } from '../../../shared/providers/containers/mocks/recorded.mock';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';
const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-prepare-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Toda a faixa das portas dos sandboxes. */
const RANGE = Array.from({ length: 12000 }, (_, index) => 20000 + index);

const RECIPE = [
  'version: 1',
  'setup: [pnpm install]',
  'run: pnpm dev',
  'ports:',
  '  - env: API_PORT',
  '  - env: WEB_PORT',
  '    open: true',
  'env:',
  '  API_URL: http://localhost:${API_PORT}',
  '',
].join('\n');

/** Um projeto (com a `.verbo`) e o registro de um sandbox dele, gravado e ainda sem portas. */
function world(busy: readonly number[] = []) {
  const project = folder();
  mkdirSync(join(project, '.verbo'));
  const records = new RecordsRepository(new FsAdapter(folder()));
  const runs = new RunsRepository();
  const table = new TableMock(busy);
  const disk = new FsAdapter('/');
  const prepare = new PrepareService(
    records,
    new PlanService(new RecipesRepository(disk), disk, new YamlAdapter()),
    new LeaseService(records, table, new RecordedDocker(), new MemoryLog()),
    runs,
  );
  const record: SandboxRecord = {
    id: 'loja-t1',
    project,
    name: 'Loja',
    path: '/sandboxes/loja-t1',
    from: 'main',
    branch: 'loja',
    ports: {},
    open: null,
    prepared: false,
    created: '2026-11-26T12:00:00.000Z',
  };
  records.put(record);
  const recipe = (text: string) => writeFileSync(join(project, '.verbo/sandbox.yaml'), text);
  return { project, records, runs, table, prepare, record, recipe };
}

/**
 * O sandbox `loja-t1` (com a receita) e, gravados ao lado, um sandbox de outro projeto
 * (`outro-1`), outro do mesmo projeto (`loja-t2`) e uma vaga da fila de testes (`tests-loja-1`),
 * com a preparação lendo o limite de sandboxes da máquina dado.
 */
function machineWorld(sandboxes: number) {
  const base = world();
  const limits = new LimitsRepository(new FsAdapter(folder()));
  limits.write({ tests: null, sandboxes, commands: null });
  const disk = new FsAdapter('/');
  const prepare = new PrepareService(
    base.records,
    new PlanService(new RecipesRepository(disk), disk, new YamlAdapter()),
    new LeaseService(base.records, base.table, new RecordedDocker(), new MemoryLog()),
    base.runs,
  );
  base.runs.readMachine(() => limits.limit('sandboxes'));
  base.records.put({ ...base.record, id: 'outro-1', project: '/repos/outro', path: '/s/outro-1' });
  base.records.put({ ...base.record, id: 'loja-t2', path: '/s/loja-t2' });
  base.records.put({ ...base.record, id: 'tests-loja-1', path: '/s/tests-loja-1', kind: 'slot' });
  base.recipe(RECIPE);
  return { ...base, prepare };
}

describe('PrepareService', () => {
  test('[PREPAR-BUS-U01] leases the ports of the recipe, records them with the open one, and starts preparing', async () => {
    const { records, runs, prepare, record, recipe } = world();
    recipe(RECIPE);
    const ready = { ...record, ports: { API_PORT: 20000, WEB_PORT: 20001 }, open: 'WEB_PORT' };
    expect(await prepare.execute('loja-t1')).toStrictEqual({
      ok: true,
      value: {
        record: ready,
        plan: {
          recipe: {
            version: 1,
            setup: ['pnpm install'],
            seed: [],
            run: 'pnpm dev',
            ports: [{ env: 'API_PORT' }, { env: 'WEB_PORT', open: true }],
            env: { API_URL: 'http://localhost:${API_PORT}' },
            copy: [],
            compose: [],
          },
          wanted: [
            { name: 'API_PORT', usual: null },
            { name: 'WEB_PORT', usual: null },
          ],
          open: 'WEB_PORT',
          composes: [],
        },
      },
    });
    expect(records.get('loja-t1')).toStrictEqual({ ok: true, value: ready });
    expect(runs.status('loja-t1')).toBe('preparing');
  });

  test('[PREPAR-BUS-U02] without a port marked open, the first one is the open one', async () => {
    const { records, prepare, record, recipe } = world();
    recipe('version: 1\nrun: npm start\nports:\n  - env: PORT\n  - env: DB_PORT\n');
    await prepare.execute('loja-t1');
    expect(records.get('loja-t1')).toStrictEqual({
      ok: true,
      value: { ...record, ports: { PORT: 20000, DB_PORT: 20001 }, open: 'PORT' },
    });
  });

  test('[PREPAR-BUS-U03] a sandbox that already had ports keeps them', async () => {
    const { records, prepare, record, recipe } = world();
    records.put({ ...record, ports: { API_PORT: 24000, WEB_PORT: 24001 }, open: 'WEB_PORT' });
    recipe(RECIPE);
    await prepare.execute('loja-t1');
    expect(records.get('loja-t1')).toStrictEqual({
      ok: true,
      value: { ...record, ports: { API_PORT: 24000, WEB_PORT: 24001 }, open: 'WEB_PORT' },
    });
  });

  test('[PREPAR-BUS-U04] a project without a recipe says how to write one, and the sandbox stays stopped', async () => {
    const { runs, prepare } = world();
    expect(await prepare.execute('loja-t1')).toStrictEqual({
      ok: false,
      error: {
        code: 'no-recipe',
        message:
          'O projeto ainda não diz como a aplicação sobe: escreva a receita (.verbo/sandbox.yaml).',
      },
    });
    expect(runs.status('loja-t1')).toBe('stopped');
  });

  test('[PREPAR-BUS-U05] a sandbox already busy comes back as it is, without recipe and without leasing', async () => {
    const { runs, table, prepare, record, recipe } = world();
    recipe(RECIPE);
    runs.set('loja-t1', 'running');
    expect(await prepare.execute('loja-t1')).toStrictEqual({
      ok: true,
      value: { record, plan: null },
    });
    expect(table.checked).toStrictEqual([]);
    expect(runs.status('loja-t1')).toBe('running');
  });

  test('[PREPAR-BUS-U06] an invalid recipe is refused before leasing, failing the sandbox with the reason', async () => {
    const { runs, table, prepare, recipe } = world();
    recipe('version: 1\nrun: pnpm dev\n');
    expect(await prepare.execute('loja-t1')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-recipe',
        message: '.verbo/sandbox.yaml: ports: Invalid input: expected array, received undefined',
      },
    });
    expect(table.checked).toStrictEqual([]);
    expect(runs.status('loja-t1')).toBe('failed');
  });

  test('[PREPAR-BUS-U07] without a free port the sandbox fails with the reason', async () => {
    const { records, runs, prepare, record, recipe } = world(RANGE);
    recipe(RECIPE);
    expect(await prepare.execute('loja-t1')).toStrictEqual({
      ok: false,
      error: { code: 'no-free-port', message: 'Nenhuma porta livre entre 20000 e 31999.' },
    });
    expect(runs.status('loja-t1')).toBe('failed');
    expect(runs.error('loja-t1')).toBe('Nenhuma porta livre entre 20000 e 31999.');
    expect(records.get('loja-t1')).toStrictEqual({ ok: true, value: record });
  });

  test('[PREPAR-BUS-U08] an unknown sandbox is refused', async () => {
    const { prepare } = world();
    expect(await prepare.execute('fantasma')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'O sandbox fantasma não existe.' },
    });
  });

  test('[PREPAR-BUS-U09] the ports published by the composes of the copy are leased too', async () => {
    const { records, prepare, record, recipe } = world();
    const path = folder();
    writeFileSync(
      join(path, 'compose.yaml'),
      'services:\n  db:\n    image: postgres\n    ports:\n      - "5432:5432"\n',
    );
    records.put({ ...record, path });
    recipe(
      'version: 1\nrun: pnpm dev\nports:\n  - env: PORT\n    default: 3333\ncompose: [compose.yaml]\n',
    );
    const prepared = await prepare.execute('loja-t1');
    const ready = { ...record, path, ports: { PORT: 20000, COMPOSE_DB_5432: 20001 }, open: 'PORT' };
    expect(prepared).toStrictEqual({
      ok: true,
      value: {
        record: ready,
        plan: {
          recipe: {
            version: 1,
            setup: [],
            seed: [],
            run: 'pnpm dev',
            ports: [{ env: 'PORT', default: 3333 }],
            env: {},
            copy: [],
            compose: ['compose.yaml'],
          },
          wanted: [
            { name: 'PORT', usual: 3333 },
            { name: 'COMPOSE_DB_5432', usual: 5432 },
          ],
          open: 'PORT',
          composes: [
            {
              file: 'compose.yaml',
              text: 'services:\n  db:\n    image: postgres\n    ports:\n      - "5432:5432"\n',
              name: null,
              published: [
                {
                  service: 'db',
                  target: 5432,
                  protocol: 'tcp',
                  ip: null,
                  host: 5432,
                  name: 'COMPOSE_DB_5432',
                },
              ],
              services: [{ name: 'db', needs: [] }],
            },
          ],
        },
      },
    });
    expect(records.get('loja-t1')).toStrictEqual({ ok: true, value: ready });
  });

  test('[PREPAR-BUS-U10] a compose of the recipe missing from the copy fails the sandbox before leasing', async () => {
    const { runs, table, prepare, recipe } = world();
    recipe('version: 1\nrun: pnpm dev\nports:\n  - env: PORT\ncompose: [compose.yaml]\n');
    expect(await prepare.execute('loja-t1')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'sandboxes/loja-t1/compose.yaml não existe.' },
    });
    expect(table.checked).toStrictEqual([]);
    expect(runs.status('loja-t1')).toBe('failed');
    expect(runs.error('loja-t1')).toBe('sandboxes/loja-t1/compose.yaml não existe.');
  });

  test('[PREPAR-BUS-U11] with the machine at its limit of sandboxes, in another project, the sandbox waits in the queue for the machine, without a plan', async () => {
    const { runs, prepare, record } = machineWorld(1);
    runs.set('outro-1', 'running');
    expect(await prepare.execute('loja-t1')).toStrictEqual({
      ok: true,
      value: { record, plan: null },
    });
    expect([runs.status('loja-t1'), runs.reason('loja-t1')]).toStrictEqual(['queued', 'machine']);
  });

  test('[PREPAR-BUS-U12] the slots of the tests hold no place of the machine: the sandbox prepares', async () => {
    const { runs, prepare } = machineWorld(1);
    runs.set('tests-loja-1', 'running');
    expect((await prepare.execute('loja-t1')).ok).toBe(true);
    expect([runs.status('loja-t1'), runs.reason('loja-t1')]).toStrictEqual([
      'preparing',
      undefined,
    ]);
  });

  test('[PREPAR-BUS-U13] with the project and the machine both at the limit, the reason is the project', async () => {
    const { project, records, runs, prepare } = machineWorld(1);
    records.setLimit(project, 1);
    runs.set('loja-t2', 'starting');
    expect((await prepare.execute('loja-t1')).ok).toBe(true);
    expect([runs.status('loja-t1'), runs.reason('loja-t1')]).toStrictEqual(['queued', 'project']);
  });

  test('[PREPAR-BUS-U14] without a limit of the project, a machine with room lets the sandbox prepare', async () => {
    const { runs, prepare } = machineWorld(2);
    runs.set('outro-1', 'running');
    expect((await prepare.execute('loja-t1')).ok).toBe(true);
    expect(runs.status('loja-t1')).toBe('preparing');
  });
});
