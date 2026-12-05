import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { IsolateService } from './isolate.service';
import type { Composed } from './plan.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-isolate-'));
  roots.push(dir);
  // A pasta do docker do sandbox fica ao lado da cópia.
  roots.push(`${dir}.docker`);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** O compose da raiz do projeto: um banco com nome fixo de container e uma URL com a porta de sempre. */
const ROOT: Composed = {
  file: 'compose.yaml',
  text: [
    'services:',
    '  db:',
    '    image: postgres:16',
    '    container_name: loja-db',
    '    ports:',
    '      - "5432:5432"',
    '  api:',
    '    image: loja/api',
    '    environment:',
    '      OTEL: http://host.docker.internal:4317',
    '',
  ].join('\n'),
  name: null,
  services: [
    { name: 'db', needs: [] },
    { name: 'api', needs: [] },
  ],
  published: [
    { service: 'db', target: 5432, protocol: 'tcp', ip: null, host: 5432, name: 'COMPOSE_DB_5432' },
  ],
};

/** O compose de uma subpasta, com `name:`, e uma porta que o sandbox não reservou. */
const INFRA: Composed = {
  file: 'infra/compose.yaml',
  text: 'name: loja\nservices:\n  otel:\n    ports:\n      - "4317:4317"\n      - "9411:9411"\n',
  name: 'loja',
  services: [{ name: 'otel', needs: [] }],
  published: [
    {
      service: 'otel',
      target: 4317,
      protocol: 'tcp',
      ip: null,
      host: 4317,
      name: 'COMPOSE_OTEL_4317',
    },
    {
      service: 'otel',
      target: 9411,
      protocol: 'tcp',
      ip: null,
      host: 9411,
      name: 'COMPOSE_OTEL_9411',
    },
  ],
};

/** Um sandbox com as portas dos composes reservadas (menos a do 9411) e o isolamento como no servidor. */
function world() {
  const path = folder();
  const docker = new RecordedMock();
  const isolate = new IsolateService(new FsAdapter('/'), new YamlAdapter(), docker);
  const record: SandboxRecord = {
    id: 'loja-t1',
    project: '/projetos/loja',
    name: 'Loja',
    path,
    from: 'main',
    branch: 'loja',
    ports: { PORT: 20000, COMPOSE_DB_5432: 20001, COMPOSE_OTEL_4317: 20002 },
    open: 'PORT',
    prepared: true,
    created: '2026-11-26T12:00:00.000Z',
  };
  return { path, docker, isolate, record };
}

describe('IsolateService', () => {
  test('[ISOLAT-BUS-U01] each compose gets a rewritten copy beside the sandbox, and the containers of the sandbox go first in the PATH', () => {
    const { path, docker, isolate, record } = world();
    expect(isolate.execute(record, [ROOT, INFRA], { 5432: 20001, 4317: 20002 })).toStrictEqual({
      ok: true,
      value: { PATH: `/verbo/bin:\${PATH}`, VERBO_CONTAINERS: `${path}.docker` },
    });
    expect(readFileSync(`${path}.docker/1-compose.yaml`, 'utf8')).toBe(
      [
        'services:',
        '  db:',
        '    image: postgres:16',
        '    ports:',
        '      - 20001:5432',
        '  api:',
        '    image: loja/api',
        '    environment:',
        '      OTEL: http://host.docker.internal:20002',
        'name: loja-loja-t1',
        '',
      ].join('\n'),
    );
    expect(readFileSync(`${path}.docker/2-compose.yaml`, 'utf8')).toBe(
      'name: loja-loja-t1\nservices:\n  otel:\n    ports:\n      - 20002:4317\n      - "9411:9411"\n',
    );
    expect(docker.isolated).toStrictEqual([
      {
        folder: `${path}.docker`,
        sandbox: 'loja-t1',
        routes: [
          {
            file: `${path}/compose.yaml`,
            rewritten: `${path}.docker/1-compose.yaml`,
            project: 'loja',
          },
          {
            file: `${path}/infra/compose.yaml`,
            rewritten: `${path}.docker/2-compose.yaml`,
            project: 'loja',
          },
        ],
        off: [],
      },
    ]);
  });

  test('[ISOLAT-BUS-U02] a compose without name in a subfolder is named after the folder', () => {
    const { docker, isolate, record } = world();
    isolate.execute(record, [{ ...INFRA, file: 'deploy/local/compose.yml', name: null }], {});
    expect(
      docker.isolated.map((isolated) => isolated.routes.map((route) => route.project)),
    ).toStrictEqual([['local']]);
  });

  test('[ISOLAT-BUS-U03] without composes nothing is written and the environment gains nothing', () => {
    const { path, docker, isolate, record } = world();
    expect(isolate.execute(record, [], { 5432: 20001 })).toStrictEqual({ ok: true, value: {} });
    expect(docker.isolated).toStrictEqual([]);
    expect(existsSync(`${path}.docker`)).toBe(false);
  });

  test('[ISOLAT-BUS-U04] a compose that cannot be rewritten passes the error on, and no docker is written', () => {
    const { docker, isolate, record } = world();
    expect(isolate.execute(record, [{ ...ROOT, text: 'services: [\n' }], {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-compose',
        message:
          'O compose não é um YAML válido: Flow sequence in block collection must be sufficiently indented and end with a ] at line 2, column 1:\n\nservices: [\n\n^\n',
      },
    });
    expect(docker.isolated).toStrictEqual([]);
  });

  test('[ISOLAT-BUS-U05] a copy that cannot be written passes the error on, and no docker is written', () => {
    const { path, docker, isolate, record } = world();
    mkdirSync(`${path}.docker/1-compose.yaml`, { recursive: true });
    expect(isolate.execute(record, [ROOT], {})).toStrictEqual({
      ok: false,
      error: {
        code: 'io-failed',
        message: `${path.slice(1)}.docker/1-compose.yaml: EISDIR: illegal operation on a directory, rename '${path}.docker/1-compose.yaml'`,
      },
    });
    expect(docker.isolated).toStrictEqual([]);
  });

  test('[ISOLAT-BUS-U06] the compose services the sandbox did not choose are turned off in the copies and in its docker', () => {
    const { path, docker, isolate, record } = world();
    const chosen = { ...record, services: ['db'] };
    expect(isolate.execute(chosen, [ROOT, INFRA], {}).ok).toBe(true);
    expect(readFileSync(`${path}.docker/1-compose.yaml`, 'utf8')).toBe(
      [
        'services:',
        '  db:',
        '    image: postgres:16',
        '    ports:',
        '      - 20001:5432',
        '  api:',
        '    image: loja/api',
        '    environment:',
        '      OTEL: http://host.docker.internal:4317',
        '    profiles:',
        '      - verbo-desligado',
        'name: loja-loja-t1',
        '',
      ].join('\n'),
    );
    expect(readFileSync(`${path}.docker/2-compose.yaml`, 'utf8')).toBe(
      'name: loja-loja-t1\nservices:\n  otel:\n    ports:\n      - 20002:4317\n      - "9411:9411"\n    profiles:\n      - verbo-desligado\n',
    );
    expect(docker.isolated.map((isolated) => isolated.off)).toStrictEqual([['api', 'otel']]);
  });
});
