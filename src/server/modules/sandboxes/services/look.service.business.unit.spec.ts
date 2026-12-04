import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { LookService } from './look.service';
import { PlanService } from './plan.service';
import { ViewService } from './view.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-look-'));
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
  '    name: Front do aluno',
  '    open: true',
  '  - env: PORT',
  'compose:',
  '  - docker-compose.yml',
  '',
].join('\n');

const COMPOSE = 'services:\n  postgres:\n    ports:\n      - 5432:5432\n';

/**
 * A cópia de uma tarefa gravada, com as portas da receita (uma com nome, a open) e a do Postgres do
 * compose, e o serviço montado como no servidor.
 */
function world() {
  const project = folder();
  const path = folder();
  mkdirSync(join(project, '.verbo'));
  writeFileSync(join(project, '.verbo/sandbox.yaml'), RECIPE);
  writeFileSync(join(path, 'docker-compose.yml'), COMPOSE);
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(folder()));
  const runs = new RunsRepository();
  const record: SandboxRecord = {
    id: 'busca-t1',
    project,
    name: 'Busca',
    path,
    from: 'main',
    branch: 'verbo/busca-t1',
    ports: { WEB_PORT: 20000, PORT: 20001, COMPOSE_POSTGRES_5432: 20002 },
    open: 'WEB_PORT',
    prepared: true,
    created: '2026-11-26T12:00:00.000Z',
    kind: 'task',
  };
  records.put(record);
  const plans = new PlanService(new RecipesRepository(disk), disk, new YamlAdapter());
  const look = new LookService(records, runs, new ViewService(runs), plans);
  return { records, runs, record, look };
}

describe('LookService', () => {
  test('[LOOK0-BUS-U01] the sandbox of the folder as it is now, each service with its port, and the output', () => {
    const { runs, record, look } = world();
    runs.set('busca-t1', 'running');
    runs.append('busca-t1', '▸ pnpm dev\npronto\n');
    expect(look.execute(record.path)).toStrictEqual({
      sandbox: {
        id: 'busca-t1',
        kind: 'task',
        project: record.project,
        name: 'Busca',
        path: record.path,
        from: 'main',
        branch: 'verbo/busca-t1',
        ports: { WEB_PORT: 20000, PORT: 20001, COMPOSE_POSTGRES_5432: 20002 },
        status: 'running',
        url: 'http://localhost:20000',
        error: null,
      },
      services: [
        { name: 'Front do aluno', variable: 'WEB_PORT', port: 20000, open: true },
        { name: 'PORT', variable: 'PORT', port: 20001, open: false },
        {
          name: 'postgres (porta 5432 do container)',
          variable: 'COMPOSE_POSTGRES_5432',
          port: 20002,
          open: false,
        },
      ],
      containers: { on: ['postgres'], off: [] },
      log: '▸ pnpm dev\npronto\n',
      position: null,
    });
  });

  test('[LOOK0-BUS-U02] without the recipe, each port is named by its variable', () => {
    const { record, look } = world();
    rmSync(join(record.project, '.verbo/sandbox.yaml'));
    expect(look.execute(record.path)?.log).toBe('');
    expect(look.execute(record.path)?.services).toStrictEqual([
      { name: 'WEB_PORT', variable: 'WEB_PORT', port: 20000, open: true },
      { name: 'PORT', variable: 'PORT', port: 20001, open: false },
      {
        name: 'COMPOSE_POSTGRES_5432',
        variable: 'COMPOSE_POSTGRES_5432',
        port: 20002,
        open: false,
      },
    ]);
  });

  test('[LOOK0-BUS-U03] a folder that is not of any sandbox gives nothing', () => {
    const { records, record, look } = world();
    expect(look.execute('/copias/outra')).toBe(null);
    records.remove('busca-t1');
    expect(look.execute(record.path)).toBe(null);
  });

  test('[LOOK0-BUS-U04] a sandbox in the queue gets its place among the ones of the same project', () => {
    const { records, runs, record, look } = world();
    const other = folder();
    const elsewhere = folder();
    records.put({ ...record, id: 'antes-t1', path: other });
    records.put({ ...record, id: 'fora-t1', path: elsewhere, project: elsewhere });
    // Um de outro projeto chegou primeiro, e um do mesmo projeto, antes deste.
    runs.set('fora-t1', 'queued');
    runs.set('antes-t1', 'queued');
    runs.set('busca-t1', 'queued');
    expect(look.execute(record.path)?.position).toBe(2);
    expect(look.execute(other)?.position).toBe(1);
    runs.set('antes-t1', 'preparing');
    expect(look.execute(record.path)?.position).toBe(1);
    expect(look.execute(other)?.position).toBe(null);
  });
});
