import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Recipe, SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RunsRepository } from '../repositories/runs.repository';
import { CopyService } from './copy.service';
import { IsolateService } from './isolate.service';
import type { Composed, Plan } from './plan.service';
import { StageService } from './stage.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-stage-'));
  roots.push(dir);
  // A pasta do docker do sandbox fica ao lado da cópia.
  roots.push(`${dir}.docker`);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const RECIPE: Recipe = {
  version: 1,
  setup: [],
  seed: [],
  run: 'pnpm dev',
  ports: [{ env: 'API_PORT', default: 3333 }],
  env: {
    API_URL: 'http://localhost:${API_PORT}',
    DATABASE_URL: 'postgres://localhost:5432/loja',
    SANDBOX_ID: 'da-receita',
    PATH: '/da/receita',
  },
  copy: ['.env'],
  compose: ['compose.yaml'],
};

const COMPOSE: Composed = {
  file: 'compose.yaml',
  text: 'services:\n  db:\n    ports:\n      - "5432:5432"\n',
  name: null,
  services: [{ name: 'db', needs: [] }],
  published: [
    { service: 'db', target: 5432, protocol: 'tcp', ip: null, host: 5432, name: 'COMPOSE_DB_5432' },
  ],
};

/**
 * Os pedidos de porta: a da receita (3333), a do banco (5432), uma segunda variável que também diz
 * 5432 (fica sem a porta de sempre), uma sem porta de sempre e uma que o sandbox não reservou.
 */
const PLAN: Plan = {
  recipe: RECIPE,
  wanted: [
    { name: 'API_PORT', usual: 3333 },
    { name: 'COMPOSE_DB_5432', usual: 5432 },
    { name: 'COMPOSE_DB_5432_2', usual: 5432 },
    { name: 'WEB_PORT', usual: null },
    { name: 'GONE_PORT', usual: 6379 },
  ],
  open: 'API_PORT',
  composes: [COMPOSE],
};

/** Um sandbox com as portas reservadas, o `.env` no projeto e a preparação como no servidor. */
function world() {
  const project = folder();
  const path = folder();
  const runs = new RunsRepository();
  const docker = new RecordedMock();
  const disk = new FsAdapter('/');
  const stage = new StageService(
    new CopyService(disk, runs),
    new IsolateService(disk, new YamlAdapter(), docker),
  );
  const record: SandboxRecord = {
    id: 'loja-t1',
    project,
    name: 'Loja',
    path,
    from: 'main',
    branch: 'loja',
    ports: { API_PORT: 20000, COMPOSE_DB_5432: 20001, COMPOSE_DB_5432_2: 20002, WEB_PORT: 20003 },
    open: 'API_PORT',
    prepared: true,
    created: '2026-11-26T12:00:00.000Z',
  };
  return { project, path, runs, docker, stage, record };
}

describe('StageService', () => {
  test('[STAGE-BUS-U01] copies and isolates with the ports of the sandbox, and gives the environment of the application', () => {
    const { project, path, runs, docker, stage, record } = world();
    writeFileSync(
      join(project, '.env'),
      'PORT=3333\nDB=postgres://localhost:5432/loja\nREDIS=localhost:6379\nNAME=${SANDBOX_NAME}\n',
    );
    expect(stage.execute(record, PLAN)).toStrictEqual({
      ok: true,
      value: {
        API_URL: 'http://localhost:20000',
        DATABASE_URL: 'postgres://localhost:20001/loja',
        PATH: '/verbo/bin:/da/receita',
        VERBO_CONTAINERS: `${path}.docker`,
        API_PORT: '20000',
        COMPOSE_DB_5432: '20001',
        COMPOSE_DB_5432_2: '20002',
        WEB_PORT: '20003',
        SANDBOX_ID: 'loja-t1',
        SANDBOX_NAME: 'Loja',
        COMPOSE_PROJECT_NAME: 'verbo-loja-t1',
      },
    });
    expect(readFileSync(join(path, '.env'), 'utf8')).toBe(
      'PORT=20000\nDB=postgres://localhost:20001/loja\nREDIS=localhost:6379\nNAME=Loja\n',
    );
    expect(readFileSync(`${path}.docker/1-compose.yaml`, 'utf8')).toBe(
      `services:\n  db:\n    ports:\n      - 20001:5432\nname: ${basename(project)}-loja-t1\n`,
    );
    expect(docker.isolated.map((isolated) => isolated.folder)).toStrictEqual([`${path}.docker`]);
    expect(runs.log('loja-t1')).toBe('▸ .env copiado\n');
  });

  test('[STAGE-BUS-U02] without composes the PATH is the one of the recipe, and a file that is missing does not stop it', () => {
    const { project, runs, docker, stage, record } = world();
    expect(stage.execute(record, { ...PLAN, composes: [] })).toStrictEqual({
      ok: true,
      value: {
        API_URL: 'http://localhost:20000',
        DATABASE_URL: 'postgres://localhost:20001/loja',
        PATH: '/da/receita',
        API_PORT: '20000',
        COMPOSE_DB_5432: '20001',
        COMPOSE_DB_5432_2: '20002',
        WEB_PORT: '20003',
        SANDBOX_ID: 'loja-t1',
        SANDBOX_NAME: 'Loja',
        COMPOSE_PROJECT_NAME: 'verbo-loja-t1',
      },
    });
    expect(docker.isolated).toStrictEqual([]);
    expect(runs.log('loja-t1')).toBe(`▸ .env não copiado: ${project.slice(1)}/.env não existe.\n`);
  });

  test('[STAGE-BUS-U03] a compose that cannot be isolated passes the error on, after the files are copied', () => {
    const { project, path, docker, stage, record } = world();
    writeFileSync(join(project, '.env'), 'PORT=3333\n');
    expect(
      stage.execute(record, { ...PLAN, composes: [{ ...COMPOSE, text: 'services: [\n' }] }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-compose',
        message:
          'O compose não é um YAML válido: Flow sequence in block collection must be sufficiently indented and end with a ] at line 2, column 1:\n\nservices: [\n\n^\n',
      },
    });
    expect(readFileSync(join(path, '.env'), 'utf8')).toBe('PORT=20000\n');
    expect(docker.isolated).toStrictEqual([]);
  });

  test('[STAGE-BUS-U04] the extra variables go over every other one, with the ports of the sandbox in place', () => {
    const { path, stage, record } = world();
    expect(
      stage.execute(record, PLAN, {
        API_PORT: '1',
        NODE_ENV: 'test',
        E2E: 'postgresql://127.0.0.1:${COMPOSE_DB_5432}/e2e',
        DB: 'localhost:5432',
      }),
    ).toStrictEqual({
      ok: true,
      value: {
        API_URL: 'http://localhost:20000',
        DATABASE_URL: 'postgres://localhost:20001/loja',
        PATH: '/verbo/bin:/da/receita',
        VERBO_CONTAINERS: `${path}.docker`,
        API_PORT: '1',
        COMPOSE_DB_5432: '20001',
        COMPOSE_DB_5432_2: '20002',
        WEB_PORT: '20003',
        SANDBOX_ID: 'loja-t1',
        SANDBOX_NAME: 'Loja',
        COMPOSE_PROJECT_NAME: 'verbo-loja-t1',
        NODE_ENV: 'test',
        E2E: 'postgresql://127.0.0.1:20001/e2e',
        DB: 'localhost:20001',
      },
    });
  });
});
