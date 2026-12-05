import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { PlanService } from './plan.service';
import { SelectService } from './select.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-select-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um banco, a inferência (pesada) e um worker que depende do banco. */
const COMPOSE =
  'services:\n  db:\n    image: postgres\n  inference:\n    image: model\n  worker:\n    image: worker\n    depends_on: [db]\n';

/** A receita com o compose; e a sem compose nenhum. */
const RECIPE = 'version: 1\nrun: pnpm dev\nports:\n  - env: PORT\ncompose: [compose.yaml]\n';
const BARE = 'version: 1\nrun: pnpm dev\nports:\n  - env: PORT\n';

/**
 * Um projeto com a receita (com ou sem o compose), o sandbox `busca` numa cópia com o compose (o
 * docker dele em `busca.docker`, com os serviços dados no ar) e a escolha por id montado como no servidor.
 */
function world(recipe = RECIPE, up: string[] = []) {
  const project = folder();
  const path = folder();
  mkdirSync(join(project, '.verbo'));
  writeFileSync(join(project, '.verbo/sandbox.yaml'), recipe);
  writeFileSync(join(path, 'compose.yaml'), COMPOSE);
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(folder()));
  const record: SandboxRecord = {
    id: 'busca',
    project,
    name: 'Busca',
    path,
    from: 'main',
    branch: 'busca',
    ports: {},
    open: null,
    prepared: true,
    created: '2026-12-01T10:00:00.000Z',
    kind: 'sandbox',
    sidecar: '/sandboxes/busca.docker',
  };
  records.put(record);
  const docker = new RecordedMock();
  docker.up['/sandboxes/busca.docker'] = up;
  const plans = new PlanService(new RecipesRepository(disk), disk, new YamlAdapter());
  return { record, records, select: new SelectService(records, plans) };
}

describe('SelectService', () => {
  test('[SELSVC-BUS-U01] saves the services chosen for the next start, once each, and the choice counts as changed', () => {
    const { record, records, select } = world();
    expect(select.execute('busca', ['worker', 'worker'])).toStrictEqual({
      ok: true,
      value: { record: { ...record, services: ['worker'] }, changed: true },
    });
    expect(records.get('busca')).toStrictEqual({
      ok: true,
      value: { ...record, services: ['worker'] },
    });
    expect(select.execute('busca', ['worker'])).toStrictEqual({
      ok: true,
      value: { record: { ...record, services: ['worker'] }, changed: false },
    });
  });

  test('[SELSVC-BUS-U02] choosing every service is the same as no choice: all of them, even ones the recipe gains later', () => {
    const { record, select } = world();
    select.execute('busca', ['db']);
    expect(select.execute('busca', ['worker', 'inference', 'db'])).toStrictEqual({
      ok: true,
      value: { record, changed: true },
    });
  });

  test('[SELSVC-BUS-U03] a service no compose has is refused, and so is a recipe without composes', () => {
    expect(world().select.execute('busca', ['redis'])).toStrictEqual({
      ok: false,
      error: {
        code: 'unknown-service',
        message: 'redis: não está nos composes da receita. Os serviços: db, inference, worker.',
      },
    });
    expect(world(BARE).select.execute('busca', ['db'])).toStrictEqual({
      ok: false,
      error: {
        code: 'unknown-service',
        message:
          'A receita do projeto não tem composes (compose: em .verbo/sandbox.yaml): não há serviços para escolher.',
      },
    });
  });

  test('[SELSVC-BUS-U04] a sandbox that does not exist is refused', () => {
    const chosen = world().select.execute('outro', null);
    expect(chosen.ok).toBe(false);
  });
});
