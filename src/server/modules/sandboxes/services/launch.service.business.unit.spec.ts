import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Recipe, SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { ScriptedMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { CopyService } from './copy.service';
import { IsolateService } from './isolate.service';
import { LaunchService } from './launch.service';
import type { Composed, Plan } from './plan.service';
import { RunService } from './run.service';
import { StageService } from './stage.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-launch-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Deixa rodar tudo o que já está na fila das promessas (sem esperar tempo nenhum). */
function settle(): Promise<void> {
  return new Promise<void>((done) => {
    setImmediate(() => {
      done();
    });
  });
}

const RECIPE: Recipe = {
  version: 1,
  setup: ['pnpm install', 'pnpm build'],
  seed: [],
  run: 'pnpm dev',
  ports: [{ env: 'API_PORT' }, { env: 'WEB_PORT', open: true }],
  env: { API_URL: 'http://localhost:${API_PORT}', MODE: 'sandbox' },
  copy: ['.env'],
  compose: [],
};

/** O plano de subida (como o PlanService o faz) da receita dada, com os composes dados. */
function planOf(recipe: Recipe = RECIPE, composes: readonly Composed[] = []): Plan {
  return {
    recipe,
    wanted: [
      { name: 'API_PORT', usual: null },
      { name: 'WEB_PORT', usual: null },
    ],
    open: 'WEB_PORT',
    composes,
  };
}

/** Um sandbox já com as portas (como o PrepareService o deixa), gravado, com o `.env` no projeto. */
function world(quick: Readonly<Record<string, number>> = {}, broken: readonly string[] = []) {
  const project = folder();
  const path = folder();
  // A pasta do docker do sandbox fica ao lado da cópia.
  roots.push(`${path}.docker`);
  writeFileSync(join(project, '.env'), 'API_PORT=${API_PORT}\nWEB=${WEB_PORT}\n');
  const records = new RecordsRepository(new FsAdapter(folder()));
  const runs = new RunsRepository();
  const supervisor = new ScriptedMock(quick, broken);
  const run = new RunService(runs, supervisor, new TableMock());
  const disk = new FsAdapter('/');
  const docker = new RecordedMock();
  const stage = new StageService(
    new CopyService(disk, runs),
    new IsolateService(disk, new YamlAdapter(), docker),
  );
  const launch = new LaunchService(records, runs, stage, run);
  const record: SandboxRecord = {
    id: 'loja-t1',
    project,
    name: 'Loja',
    path,
    from: 'main',
    branch: 'loja',
    ports: { API_PORT: 20000, WEB_PORT: 20001 },
    open: 'WEB_PORT',
    prepared: false,
    created: '2026-11-26T12:00:00.000Z',
  };
  records.put(record);
  runs.set('loja-t1', 'preparing');
  return { path, records, runs, supervisor, docker, launch, record };
}

describe('LaunchService', () => {
  test('[LAUNCH-BUS-U01] the first launch copies the files, runs the setup once and brings the application up', async () => {
    const { path, records, runs, supervisor, launch, record } = world({
      'pnpm install': 0,
      'pnpm build': 0,
    });
    const launched = launch.execute(record, planOf());
    await settle();
    expect(readFileSync(join(path, '.env'), 'utf8')).toBe('API_PORT=20000\nWEB=20001\n');
    expect(supervisor.spawned.map((spawned) => spawned.script)).toStrictEqual([
      'pnpm install',
      'pnpm build',
      'pnpm dev',
    ]);
    expect(supervisor.spawned[2]?.cwd).toBe(path);
    // Sem terminal, a aplicação só colore a saída se alguém pedir.
    expect(supervisor.spawned[2]?.env).toStrictEqual({
      FORCE_COLOR: '1',
      CLICOLOR_FORCE: '1',
      COMPOSE_ANSI: 'always',
      API_URL: 'http://localhost:20000',
      MODE: 'sandbox',
      API_PORT: '20000',
      WEB_PORT: '20001',
      SANDBOX_ID: 'loja-t1',
      SANDBOX_NAME: 'Loja',
      COMPOSE_PROJECT_NAME: 'verbo-loja-t1',
    });
    expect(records.get('loja-t1')).toStrictEqual({
      ok: true,
      value: { ...record, prepared: true },
    });
    expect(runs.status('loja-t1')).toBe('running');
    supervisor.spawned[2]?.finish(0);
    await launched;
    expect(runs.log('loja-t1')).toBe(
      '▸ .env copiado\n▸ pnpm install\n▸ pnpm build\n▸ pnpm dev\n▸ a aplicação saiu (código 0)\n',
    );
    expect(runs.status('loja-t1')).toBe('stopped');
  });

  test('[LAUNCH-BUS-U02] an application that exits on its own fails the sandbox with the exit code', async () => {
    const { runs, supervisor, launch, record } = world();
    const launched = launch.execute({ ...record, prepared: true }, planOf());
    await settle();
    supervisor.spawned[0]?.finish(137);
    await launched;
    expect(runs.status('loja-t1')).toBe('failed');
    expect(runs.error('loja-t1')).toBe('A aplicação saiu com o código 137.');
    expect(runs.current('loja-t1')).toBe(undefined);
  });

  test('[LAUNCH-BUS-U03] a prepared copy skips the setup', async () => {
    const { supervisor, launch, record } = world({ 'pnpm install': 0, 'pnpm build': 0 });
    void launch.execute({ ...record, prepared: true }, planOf());
    await settle();
    expect(supervisor.spawned.map((spawned) => spawned.script)).toStrictEqual(['pnpm dev']);
  });

  test('[LAUNCH-BUS-U04] a setup step that fails stops there, and the copy is not prepared', async () => {
    const { records, runs, supervisor, launch, record } = world({ 'pnpm install': 2 });
    await launch.execute(record, planOf());
    expect(supervisor.spawned.map((spawned) => spawned.script)).toStrictEqual(['pnpm install']);
    expect(runs.status('loja-t1')).toBe('failed');
    expect(runs.error('loja-t1')).toBe('O passo "pnpm install" saiu com o código 2.');
    expect(records.get('loja-t1')).toStrictEqual({ ok: true, value: record });
  });

  test('[LAUNCH-BUS-U05] a stop asked during the setup is honored before the next step', async () => {
    const { records, runs, supervisor, launch, record } = world();
    const launched = launch.execute(record, planOf());
    runs.set('loja-t1', 'stopping');
    await runs.current('loja-t1')?.stop();
    await launched;
    expect(supervisor.spawned.map((spawned) => spawned.script)).toStrictEqual(['pnpm install']);
    expect(runs.status('loja-t1')).toBe('stopped');
    expect(runs.log('loja-t1')).toBe('▸ .env copiado\n▸ pnpm install\n▸ parado\n');
    expect(records.get('loja-t1')).toStrictEqual({ ok: true, value: record });
  });

  test('[LAUNCH-BUS-U06] a stop asked while the last setup step ends keeps the copy prepared, but not up', async () => {
    const { records, runs, supervisor, launch, record } = world();
    const launched = launch.execute(record, planOf({ ...RECIPE, setup: ['pnpm install'] }));
    runs.set('loja-t1', 'stopping');
    supervisor.spawned[0]?.finish(0);
    await launched;
    expect(supervisor.spawned.map((spawned) => spawned.script)).toStrictEqual(['pnpm install']);
    expect(runs.status('loja-t1')).toBe('stopped');
    expect(records.get('loja-t1')).toStrictEqual({
      ok: true,
      value: { ...record, prepared: true },
    });
  });

  test('[LAUNCH-BUS-U07] stopping the running application leaves the sandbox stopped, not failed', async () => {
    const { runs, launch, record } = world();
    const launched = launch.execute({ ...record, prepared: true }, planOf());
    await settle();
    runs.set('loja-t1', 'stopping');
    await runs.current('loja-t1')?.stop();
    await launched;
    expect(runs.status('loja-t1')).toBe('stopped');
    expect(runs.error('loja-t1')).toBe(null);
    expect(runs.log('loja-t1')).toBe('▸ .env copiado\n▸ pnpm dev\n▸ parado\n');
  });

  test('[LAUNCH-BUS-U08] an application that does not start fails the sandbox with the reason', async () => {
    const { runs, launch, record } = world({}, ['pnpm dev']);
    await launch.execute({ ...record, prepared: true }, planOf());
    expect(runs.status('loja-t1')).toBe('failed');
    expect(runs.error('loja-t1')).toBe('Não deu para rodar: pnpm dev');
    expect(runs.log('loja-t1')).toBe('▸ .env copiado\n▸ pnpm dev\n');
  });

  test('[LAUNCH-BUS-U09] an application that ends well on its own leaves the sandbox stopped, without error', async () => {
    const { runs, supervisor, launch, record } = world();
    const launched = launch.execute({ ...record, prepared: true }, planOf());
    await settle();
    supervisor.spawned[0]?.finish(0);
    await launched;
    expect(runs.status('loja-t1')).toBe('stopped');
    expect(runs.error('loja-t1')).toBe(null);
  });

  test('[LAUNCH-BUS-U10] a stop asked before the launch begins keeps anything from running', async () => {
    const { runs, supervisor, launch, record } = world();
    runs.set('loja-t1', 'stopping');
    await launch.execute(record, planOf());
    expect(supervisor.spawned).toStrictEqual([]);
    expect(runs.status('loja-t1')).toBe('stopped');
  });

  test('[LAUNCH-BUS-U11] the composes of the plan are isolated, and the application finds the containers of the sandbox first in the PATH', async () => {
    const { path, supervisor, docker, launch, record } = world();
    const composed: Composed = {
      file: 'compose.yaml',
      text: 'services:\n  db:\n    image: postgres\n    ports:\n      - "5432:5432"\n',
      name: null,
      services: [{ name: 'db', needs: [] }],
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
    };
    const ready = { ...record, prepared: true, ports: { ...record.ports, COMPOSE_DB_5432: 20002 } };
    void launch.execute(ready, {
      ...planOf(RECIPE, [composed]),
      wanted: [
        { name: 'API_PORT', usual: null },
        { name: 'WEB_PORT', usual: null },
        { name: 'COMPOSE_DB_5432', usual: 5432 },
      ],
    });
    await settle();
    expect(readFileSync(`${path}.docker/1-compose.yaml`, 'utf8')).toBe(
      `services:\n  db:\n    image: postgres\n    ports:\n      - 20002:5432\nname: ${basename(record.project)}-loja-t1\n`,
    );
    expect(docker.isolated).toStrictEqual([
      {
        folder: `${path}.docker`,
        sandbox: 'loja-t1',
        routes: [
          {
            file: `${path}/compose.yaml`,
            rewritten: `${path}.docker/1-compose.yaml`,
            project: basename(record.project),
          },
        ],
        off: [],
      },
    ]);
    expect(supervisor.spawned.map((spawned) => [spawned.script, spawned.env])).toStrictEqual([
      [
        'pnpm dev',
        {
          FORCE_COLOR: '1',
          CLICOLOR_FORCE: '1',
          COMPOSE_ANSI: 'always',
          API_URL: 'http://localhost:20000',
          MODE: 'sandbox',
          PATH: `/verbo/bin:\${PATH}`,
          VERBO_CONTAINERS: `${path}.docker`,
          API_PORT: '20000',
          WEB_PORT: '20001',
          COMPOSE_DB_5432: '20002',
          SANDBOX_ID: 'loja-t1',
          SANDBOX_NAME: 'Loja',
          COMPOSE_PROJECT_NAME: 'verbo-loja-t1',
        },
      ],
    ]);
  });

  test('[LAUNCH-BUS-U12] a compose that cannot be isolated fails the sandbox before anything runs', async () => {
    const { runs, supervisor, docker, launch, record } = world();
    const composed: Composed = {
      file: 'compose.yaml',
      text: 'services: [\n',
      name: null,
      published: [],
      services: [],
    };
    await launch.execute({ ...record, prepared: true }, planOf(RECIPE, [composed]));
    expect(supervisor.spawned).toStrictEqual([]);
    expect(docker.isolated).toStrictEqual([]);
    expect(runs.status('loja-t1')).toBe('failed');
    expect(runs.error('loja-t1')).toBe(
      'O compose não é um YAML válido: Flow sequence in block collection must be sufficiently indented and end with a ] at line 2, column 1:\n\nservices: [\n\n^\n',
    );
  });

  test('[LAUNCH-BUS-U13] the seed runs after the setup, on the first launch only, and a seed that fails stops there', async () => {
    const seeded = { ...RECIPE, seed: ['pnpm db:reset'] };
    const first = world({ 'pnpm install': 0, 'pnpm build': 0, 'pnpm db:reset': 0 });
    const launched = first.launch.execute(first.record, planOf(seeded));
    await settle();
    expect(first.supervisor.spawned.map((spawned) => spawned.script)).toStrictEqual([
      'pnpm install',
      'pnpm build',
      'pnpm db:reset',
      'pnpm dev',
    ]);
    first.supervisor.spawned[3]?.finish(0);
    await launched;
    const again = world({}, []);
    const prepared = { ...again.record, prepared: true };
    const relaunched = again.launch.execute(prepared, planOf(seeded));
    await settle();
    expect(again.supervisor.spawned.map((spawned) => spawned.script)).toStrictEqual(['pnpm dev']);
    again.supervisor.spawned[0]?.finish(0);
    await relaunched;
    const broken = world({ 'pnpm install': 0, 'pnpm build': 0, 'pnpm db:reset': 1 });
    await broken.launch.execute(broken.record, planOf(seeded));
    expect(broken.runs.status('loja-t1')).toBe('failed');
    expect(broken.runs.error('loja-t1')).toBe('O passo "pnpm db:reset" saiu com o código 1.');
    expect(broken.records.get('loja-t1')).toStrictEqual({ ok: true, value: broken.record });
  });

  test('[LAUNCH-BUS-U14] the run and the command of each chosen port go up together, in one shell line', async () => {
    const { runs, supervisor, launch, record } = world();
    const recipe: Recipe = {
      ...RECIPE,
      ports: [
        { env: 'API_PORT', run: 'pnpm --filter api dev' },
        { env: 'WEB_PORT', open: true, run: 'pnpm --filter web dev' },
      ],
    };
    void launch.execute({ ...record, prepared: true, apps: ['API_PORT'] }, planOf(recipe));
    await settle();
    expect(supervisor.spawned.map((spawned) => spawned.script)).toStrictEqual([
      '(pnpm dev) & (pnpm --filter api dev) & wait',
    ]);
    expect(runs.status('loja-t1')).toBe('running');
  });

  test('[LAUNCH-BUS-U15] without a run, no choice brings up every port with a command, and one alone goes as it is', async () => {
    const { supervisor, launch, record } = world();
    const { run: _run, ...rest } = RECIPE;
    const recipe: Recipe = {
      ...rest,
      ports: [
        { env: 'API_PORT', run: 'api' },
        { env: 'WEB_PORT', open: true, run: 'web' },
      ],
    };
    void launch.execute({ ...record, prepared: true }, planOf(recipe));
    void launch.execute(
      { ...record, id: 'loja-t2', prepared: true, apps: ['WEB_PORT'] },
      planOf(recipe),
    );
    await settle();
    expect(supervisor.spawned.map((spawned) => spawned.script)).toStrictEqual([
      '(api) & (web) & wait',
      'web',
    ]);
  });

  test('[LAUNCH-BUS-U16] with nothing chosen to go up, the sandbox fails saying so', async () => {
    const { runs, supervisor, launch, record } = world();
    const { run: _run, ...rest } = RECIPE;
    const recipe: Recipe = { ...rest, ports: [{ env: 'WEB_PORT', open: true, run: 'web' }] };
    await launch.execute({ ...record, prepared: true, apps: [] }, planOf(recipe));
    expect(supervisor.spawned).toStrictEqual([]);
    expect(runs.status('loja-t1')).toBe('failed');
    expect(runs.error('loja-t1')).toBe('Nenhuma parte da aplicação está marcada para subir.');
  });
});
