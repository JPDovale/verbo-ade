import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecordsRepository } from '../repositories/records.repository';
import { PlanService } from './plan.service';
import { ChooseAppsService } from './choose-apps.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-choose-apps-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** A receita com a API no run e os dois fronts com comando próprio; e a sem run nenhum. */
const RECIPE =
  'version: 1\nrun: pnpm api\nports:\n  - env: PORT\n  - env: WEB_PORT\n    name: Loja\n    run: pnpm web\n  - env: ADMIN_PORT\n    run: pnpm admin\n';
const ONLY_APPS =
  'version: 1\nports:\n  - env: WEB_PORT\n    run: pnpm web\n  - env: ADMIN_PORT\n    run: pnpm admin\n';

/** Um projeto com a receita dada e o sandbox `busca` dele, gravado (com o que mais vier, a escolha). */
function world(recipe = RECIPE, extra: Partial<SandboxRecord> = {}) {
  const project = folder();
  mkdirSync(join(project, '.verbo'));
  writeFileSync(join(project, '.verbo/sandbox.yaml'), recipe);
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(folder()));
  const record: SandboxRecord = {
    id: 'busca',
    project,
    name: 'Busca',
    path: folder(),
    from: 'main',
    branch: 'busca',
    ports: {},
    open: null,
    prepared: true,
    created: '2026-12-01T10:00:00.000Z',
    kind: 'sandbox',
    ...extra,
  };
  records.put(record);
  const plans = new PlanService(new RecipesRepository(disk), disk, new YamlAdapter());
  return { record, records, service: new ChooseAppsService(records, plans) };
}

describe('ChooseAppsService', () => {
  test('[CHAPPS-BUS-U01] saves the ports chosen for the next start, once each', () => {
    const { record, records, service } = world();
    expect(service.execute('busca', ['WEB_PORT', 'WEB_PORT'])).toStrictEqual({
      ok: true,
      value: { ...record, apps: ['WEB_PORT'] },
    });
    expect(records.get('busca')).toStrictEqual({
      ok: true,
      value: { ...record, apps: ['WEB_PORT'] },
    });
  });

  test('[CHAPPS-BUS-U02] choosing all of them is the same as not choosing, and none is kept when the recipe has a run', () => {
    const { record, service } = world(RECIPE, { apps: ['WEB_PORT'] });
    const { apps: _chosen, ...plain } = record;
    expect(service.execute('busca', ['ADMIN_PORT', 'WEB_PORT'])).toStrictEqual({
      ok: true,
      value: plain,
    });
    expect(service.execute('busca', [])).toStrictEqual({ ok: true, value: { ...plain, apps: [] } });
    expect(service.execute('busca', null)).toStrictEqual({ ok: true, value: plain });
  });

  test('[CHAPPS-BUS-U03] refuses a port without a command of its own, saying which have one', () => {
    const { service } = world();
    expect(service.execute('busca', ['PORT'])).toStrictEqual({
      ok: false,
      error: {
        code: 'unknown-app',
        message: 'PORT: não é uma porta com comando próprio. As que têm: WEB_PORT, ADMIN_PORT.',
      },
    });
  });

  test('[CHAPPS-BUS-U04] without a run in the recipe, choosing none is refused', () => {
    const { service } = world(ONLY_APPS);
    expect(service.execute('busca', [])).toStrictEqual({
      ok: false,
      error: {
        code: 'no-app',
        message: 'Marque pelo menos uma: a receita não tem run, e sem nenhuma nada subiria.',
      },
    });
  });
});
