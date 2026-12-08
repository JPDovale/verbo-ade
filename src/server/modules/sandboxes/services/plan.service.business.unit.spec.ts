import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, assert, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { PlanService, type Composed } from './plan.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-plan-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um compose com um banco, um coletor (com um intervalo) e um serviço só de dentro da rede. */
const COMPOSE = [
  'services:',
  '  db:',
  '    image: postgres:16',
  '    container_name: loja-db',
  '    ports:',
  '      - "5432:5432"',
  '  otel-collector:',
  '    image: otel/opentelemetry-collector',
  '    ports:',
  '      - "4317-4318:4317-4318"',
  '  worker:',
  '    image: loja/worker',
  '    ports:',
  '      - "9000"',
  '',
].join('\n');

/** Um projeto (com a `.verbo`), a cópia de um sandbox dele e o plano montado como no servidor. */
function world() {
  const project = folder();
  const path = folder();
  mkdirSync(join(project, '.verbo'));
  const disk = new FsAdapter('/');
  const plans = new PlanService(new RecipesRepository(disk), disk, new YamlAdapter());
  const record: SandboxRecord = {
    id: 'loja-t1',
    project,
    name: 'Loja',
    path,
    from: 'main',
    branch: 'loja',
    ports: {},
    open: null,
    prepared: false,
    created: '2026-11-26T12:00:00.000Z',
  };
  const recipe = (text: string) => writeFileSync(join(project, '.verbo/sandbox.yaml'), text);
  const copied = (file: string, text: string) => {
    mkdirSync(join(path, file, '..'), { recursive: true });
    writeFileSync(join(path, file), text);
  };
  return { path, plans, record, recipe, copied };
}

/** Um compose só com os serviços (o que a escolha olha). */
function servicesOnly(file: string, services: Composed['services']): Composed {
  return { file, text: '', name: null, published: [], services };
}

describe('PlanService', () => {
  test('[PLAN-BUS-U01] the ports of the recipe and the ones the composes publish are wanted, each in its own variable', () => {
    const { plans, record, recipe, copied } = world();
    recipe(
      'version: 1\nrun: pnpm dev\nports:\n  - env: API_PORT\n    default: 3333\n  - env: WEB_PORT\n    open: true\ncompose: [infra/compose.yaml]\n',
    );
    copied('infra/compose.yaml', COMPOSE);
    expect(plans.execute(record)).toStrictEqual({
      ok: true,
      value: {
        recipe: {
          version: 1,
          setup: [],
          seed: [],
          run: 'pnpm dev',
          ports: [
            { env: 'API_PORT', default: 3333 },
            { env: 'WEB_PORT', open: true },
          ],
          env: {},
          copy: [],
          compose: ['infra/compose.yaml'],
        },
        wanted: [
          { name: 'API_PORT', usual: 3333 },
          { name: 'WEB_PORT', usual: null },
          { name: 'COMPOSE_DB_5432', usual: 5432 },
          { name: 'COMPOSE_OTEL_COLLECTOR_4317', usual: 4317 },
          { name: 'COMPOSE_OTEL_COLLECTOR_4318', usual: 4318 },
        ],
        open: 'WEB_PORT',
        composes: [
          {
            file: 'infra/compose.yaml',
            text: COMPOSE,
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
              {
                service: 'otel-collector',
                target: 4317,
                protocol: 'tcp',
                ip: null,
                host: 4317,
                name: 'COMPOSE_OTEL_COLLECTOR_4317',
              },
              {
                service: 'otel-collector',
                target: 4318,
                protocol: 'tcp',
                ip: null,
                host: 4318,
                name: 'COMPOSE_OTEL_COLLECTOR_4318',
              },
            ],
            services: [
              { name: 'db', needs: [] },
              { name: 'otel-collector', needs: [] },
              { name: 'worker', needs: [] },
            ],
          },
        ],
      },
    });
  });

  test('[PLAN-BUS-U02] a variable already taken (by the recipe or another compose) gets _2, _3…', () => {
    const { plans, record, recipe, copied } = world();
    recipe(
      'version: 1\nrun: pnpm dev\nports:\n  - env: COMPOSE_DB_5432\ncompose: [a.yaml, b.yaml]\n',
    );
    copied('a.yaml', 'name: loja\nservices:\n  db:\n    ports: ["5432:5432"]\n');
    copied('b.yaml', 'services:\n  db:\n    ports: ["127.0.0.1:15432:5432"]\n');
    const plan = plans.execute(record);
    assert(plan.ok && plan.value !== null);
    expect(plan.value.wanted).toStrictEqual([
      { name: 'COMPOSE_DB_5432', usual: null },
      { name: 'COMPOSE_DB_5432_2', usual: 5432 },
      { name: 'COMPOSE_DB_5432_3', usual: 15432 },
    ]);
    expect(plan.value.composes.map((composed) => composed.name)).toStrictEqual(['loja', null]);
    expect(plan.value.open).toBe('COMPOSE_DB_5432');
  });

  test('[PLAN-BUS-U03] without a port marked open, the first port of the recipe is the open one', () => {
    const { plans, record, recipe } = world();
    recipe('version: 1\nrun: npm start\nports:\n  - env: PORT\n  - env: DB_PORT\n');
    const plan = plans.execute(record);
    assert(plan.ok && plan.value !== null);
    expect(plan.value.open).toBe('PORT');
    expect(plan.value.composes).toStrictEqual([]);
  });

  test('[PLAN-BUS-U04] a compose that is not valid YAML is refused, naming the file', () => {
    const { plans, record, recipe, copied } = world();
    recipe('version: 1\nrun: pnpm dev\nports:\n  - env: PORT\ncompose: [compose.yaml]\n');
    copied('compose.yaml', 'services: [\n');
    expect(plans.execute(record)).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-compose',
        message:
          'compose.yaml: O compose não é um YAML válido: Flow sequence in block collection must be sufficiently indented and end with a ] at line 2, column 1:\n\nservices: [\n\n^\n',
      },
    });
  });

  test('[PLAN-BUS-U05] a compose missing from the copy passes the error on', () => {
    const { path, plans, record, recipe } = world();
    recipe('version: 1\nrun: pnpm dev\nports:\n  - env: PORT\ncompose: [compose.yaml]\n');
    expect(plans.execute(record)).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: `${path.slice(1)}/compose.yaml não existe.` },
    });
  });

  test('[PLAN-BUS-U06] without a recipe there is no plan', () => {
    const { plans, record } = world();
    expect(plans.execute(record)).toStrictEqual({ ok: true, value: null });
  });

  test('[PLAN-BUS-U07] an invalid recipe passes the error on', () => {
    const { plans, record, recipe } = world();
    recipe('version: 1\nrun: pnpm dev\nports: []\n');
    expect(plans.execute(record)).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-recipe',
        message: '.verbo/sandbox.yaml: ports: Too small: expected array to have >=1 items',
      },
    });
  });

  test('[PLAN-BUS-U08] without a choice every compose service runs; with one, the chosen ones and what they depend on, across composes', () => {
    const composes = [
      servicesOnly('compose.yaml', [
        { name: 'db', needs: [] },
        { name: 'api', needs: ['db', 'cache'] },
        { name: 'inference', needs: [] },
      ]),
      servicesOnly('infra/compose.yaml', [
        { name: 'cache', needs: [] },
        { name: 'grafana', needs: [] },
      ]),
    ];
    expect(PlanService.containersOf(composes)).toStrictEqual({
      on: ['db', 'api', 'inference', 'cache', 'grafana'],
      off: [],
    });
    expect(PlanService.containersOf(composes, ['api'])).toStrictEqual({
      on: ['db', 'api', 'cache'],
      off: ['inference', 'grafana'],
    });
    expect(PlanService.containersOf(composes, [])).toStrictEqual({
      on: [],
      off: ['db', 'api', 'inference', 'cache', 'grafana'],
    });
  });

  test('[PLAN-BUS-U09] in a context, the plan carries the ports of the sandboxes that go up together, each after the name of its repository; alone, none', () => {
    const { record, recipe } = world();
    recipe('version: 1\nrun: pnpm dev\nports:\n  - env: PORT\n');
    const records = new RecordsRepository(new FsAdapter(folder()));
    const disk = new FsAdapter('/');
    const plans = new PlanService(new RecipesRepository(disk), disk, new YamlAdapter(), records);
    const leader = { ...record, ports: { PORT: 20000 } };
    const api = {
      ...record,
      id: 'api-t2',
      project: '/repos/minha-api',
      ports: { PORT: 20001, DB: 20002 },
      context: 'loja-t1',
    };
    records.put(leader);
    const alone = plans.execute(leader);
    expect(alone.ok && alone.value?.group).toBe(undefined);
    records.put(api);
    const together = plans.execute(leader);
    expect(together.ok && together.value?.group).toStrictEqual({
      MINHA_API_PORT: '20001',
      MINHA_API_DB: '20002',
    });
  });
});
