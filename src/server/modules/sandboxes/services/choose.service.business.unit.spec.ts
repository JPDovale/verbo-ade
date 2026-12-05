import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as FixedGit } from '../../../shared/providers/git/mocks/fixed.mock';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { ChooseService } from './choose.service';
import { SelectService } from './select.service';
import { PlanService } from './plan.service';
import { RegisterService } from './register.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-choose-'));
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
 * Um projeto com a receita (com ou sem o compose), a cópia de uma tarefa já registrada e a escolha
 * montada como no servidor.
 */
function world(recipe = RECIPE) {
  const project = folder();
  const path = folder();
  mkdirSync(join(project, '.verbo'));
  writeFileSync(join(project, '.verbo/sandbox.yaml'), recipe);
  writeFileSync(join(path, 'compose.yaml'), COMPOSE);
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(folder()));
  const record: SandboxRecord = {
    id: 'busca-t1',
    project,
    name: 'Busca',
    path,
    from: 'main',
    branch: 'verbo/busca-t1',
    ports: {},
    open: null,
    prepared: false,
    created: '2026-11-26T12:00:00.000Z',
    kind: 'task',
  };
  records.put(record);
  const git = new FixedGit([project], 'Ana', { all: ['main'], current: 'main' });
  const register = new RegisterService(records, git, new FsAdapter(folder()), new FixedMock());
  const plans = new PlanService(new RecipesRepository(disk), disk, new YamlAdapter());
  return {
    path,
    record,
    records,
    choose: new ChooseService(register, new SelectService(records, plans)),
  };
}

describe('ChooseService', () => {
  test('[CHOOS-BUS-U01] the chosen services are saved in the sandbox, once each, and the choice counts as changed', async () => {
    const { path, record, records, choose } = world();
    expect(await choose.execute(path, ['worker', 'worker'])).toStrictEqual({
      ok: true,
      value: { record: { ...record, services: ['worker'] }, changed: true },
    });
    expect(records.get('busca-t1')).toStrictEqual({
      ok: true,
      value: { ...record, services: ['worker'] },
    });
  });

  test('[CHOOS-BUS-U02] the same services in another order change nothing', async () => {
    const { path, record, records, choose } = world();
    records.put({ ...record, services: ['db', 'worker'] });
    expect(await choose.execute(path, ['worker', 'db'])).toStrictEqual({
      ok: true,
      value: { record: { ...record, services: ['db', 'worker'] }, changed: false },
    });
  });

  test('[CHOOS-BUS-U03] with null the choice goes back to every service', async () => {
    const { path, record, records, choose } = world();
    records.put({ ...record, services: ['db'] });
    expect(await choose.execute(path, null)).toStrictEqual({
      ok: true,
      value: { record, changed: true },
    });
    expect(await choose.execute(path, null)).toStrictEqual({
      ok: true,
      value: { record, changed: false },
    });
  });

  test('[CHOOS-BUS-U04] a service no compose of the recipe has is refused, with the ones that exist', async () => {
    const { path, record, records, choose } = world();
    expect(await choose.execute(path, ['db', 'redis'])).toStrictEqual({
      ok: false,
      error: {
        code: 'unknown-service',
        message: 'redis: não está nos composes da receita. Os serviços: db, inference, worker.',
      },
    });
    expect(records.get('busca-t1')).toStrictEqual({ ok: true, value: record });
  });

  test('[CHOOS-BUS-U05] a recipe without composes has no services to choose', async () => {
    const { path, choose } = world(BARE);
    expect(await choose.execute(path, ['db'])).toStrictEqual({
      ok: false,
      error: {
        code: 'unknown-service',
        message:
          'A receita do projeto não tem composes (compose: em .verbo/sandbox.yaml): não há serviços para escolher.',
      },
    });
  });
});
