import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import {
  recipeStored,
  type Recipe,
  type Suite,
  type SuiteResult,
  type TestRun,
} from '../../../../shared/schemas/sandbox.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { QueueRepository } from '../repositories/queue.repository';
import { RecallService } from './recall.service';
import { RememberService } from './remember.service';

const AT = '2026-11-26T12:00:00.000Z';

const roots: string[] = [];

/** Uma pasta de configuração vazia, apagada no fim do caso. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-queue-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** A fila gravando numa pasta nova (ou na dada). */
function fresh(dir = root()): QueueRepository {
  return new QueueRepository(new FsAdapter(dir));
}

/** Uma execução na fila do projeto `/loja`, com os campos dados. */
function queued(id: string, fields: Partial<TestRun> = {}): TestRun {
  return {
    id,
    project: '/loja',
    source: '/loja',
    branch: 'main',
    commit: 'foto-1',
    base: null,
    suites: ['unit'],
    requester: null,
    status: 'queued',
    slot: null,
    ahead: 0,
    created: AT,
    started: null,
    finished: null,
    results: [],
    error: null,
    ...fields,
  };
}

/** A receita do projeto: o setup e duas baterias (`unit` com limite de 60 s). */
const RECIPE = recipeStored.schema.parse({
  version: 1,
  setup: ['pnpm install'],
  run: 'pnpm dev',
  ports: [{ env: 'PORT' }],
  tests: {
    suites: [
      { id: 'unit', run: 'pnpm test', timeout: 60 },
      { id: 'e2e', run: 'pnpm e2e' },
    ],
  },
});

/** A receita com uma mudança (numa cópia). */
function changed(change: (recipe: Recipe) => void): Recipe {
  const recipe = structuredClone(RECIPE);
  change(recipe);
  return recipe;
}

/** A receita com uma mudança numa das baterias (pela posição). */
function changedSuite(at: number, change: (suite: Suite) => void): Recipe {
  return changed((recipe) => {
    recipe.tests?.suites.slice(at, at + 1).forEach(change);
  });
}

/** Uma execução da foto com a árvore `arvore-a`, na base `main`. */
function photo(id: string, fields: Partial<TestRun> = {}): TestRun {
  return queued(id, { tree: 'arvore-a', base: 'main', suites: ['unit', 'e2e'], ...fields });
}

/** O resultado de uma bateria que rodou. */
function result(suite: string, fields: Partial<SuiteResult> = {}): SuiteResult {
  return { suite, status: 'passed', code: 0, seconds: 42, tail: 'tudo certo', ...fields };
}

describe('RecallService', () => {
  test('[RECALL-BUS-U01] a suite that passed is recalled for another run of the same tree, marked with the run it came from, also after a new reading', () => {
    const dir = root();
    new RememberService(fresh(dir)).execute(photo('t-1'), RECIPE, result('unit'));
    const queue = fresh(dir);
    expect(
      new RecallService(queue).execute(photo('t-2', { commit: 'foto-2' }), RECIPE, 'unit'),
    ).toStrictEqual(result('unit', { reused: 't-1' }));
    expect(new RecallService(queue).execute(photo('t-2'), RECIPE, 'e2e')).toBeUndefined();
  });

  test('[RECALL-BUS-U02] another tree, another base or a run without a tree recalls nothing', () => {
    const queue = fresh();
    new RememberService(queue).execute(photo('t-1'), RECIPE, result('unit'));
    expect(
      new RecallService(queue).execute(photo('t-2', { tree: 'arvore-b' }), RECIPE, 'unit'),
    ).toBeUndefined();
    expect(
      new RecallService(queue).execute(photo('t-2', { base: 'features' }), RECIPE, 'unit'),
    ).toBeUndefined();
    expect(
      new RecallService(queue).execute(photo('t-2', { base: null }), RECIPE, 'unit'),
    ).toBeUndefined();
    const { tree: _tree, ...old } = photo('t-2');
    expect(new RecallService(queue).execute(old, RECIPE, 'unit')).toBeUndefined();
    new RememberService(queue).execute(old, RECIPE, result('e2e'));
    expect(new RecallService(queue).execute(photo('t-3'), RECIPE, 'e2e')).toBeUndefined();
  });

  test('[RECALL-BUS-U03] changing what defines the suite in the recipe recalls nothing; changing another suite does not matter', () => {
    const queue = fresh();
    new RememberService(queue).execute(photo('t-1'), RECIPE, result('unit'));
    const unit = (recipe: Recipe): SuiteResult | undefined =>
      new RecallService(queue).execute(photo('t-2'), recipe, 'unit');
    expect(unit(changed((one) => void (one.setup = ['pnpm ci'])))).toBeUndefined();
    expect(unit(changed((one) => void (one.env = { NODE_ENV: 'test' })))).toBeUndefined();
    expect(unit(changedSuite(0, (suite) => void (suite.run = 'pnpm vitest')))).toBeUndefined();
    expect(unit(changedSuite(0, (suite) => void (suite.timeout = 90)))).toBeUndefined();
    expect(unit(changedSuite(1, (suite) => void (suite.run = 'pnpm playwright')))?.reused).toBe(
      't-1',
    );
    expect(new RecallService(queue).execute(photo('t-2'), RECIPE, 'lint')).toBeUndefined();
  });

  test('[RECALL-BUS-U04] a run limited to paths never recalls a full one, nor the other way round', () => {
    const queue = fresh();
    const scoped = changedSuite(0, (suite) => void (suite.paths = 'pnpm vitest run $VERBO_PATHS'));
    new RememberService(queue).execute(photo('t-1'), scoped, result('unit'));
    new RememberService(queue).execute(
      photo('t-2', { paths: ['src/a.spec.ts'] }),
      scoped,
      result('unit', { seconds: 3 }),
    );
    expect(
      new RecallService(queue).execute(photo('t-3', { paths: ['src/b.spec.ts'] }), scoped, 'unit'),
    ).toBeUndefined();
    expect(new RecallService(queue).execute(photo('t-3'), scoped, 'unit')).toStrictEqual(
      result('unit', { reused: 't-1' }),
    );
    expect(
      new RecallService(queue).execute(photo('t-4', { paths: ['src/a.spec.ts'] }), scoped, 'unit'),
    ).toStrictEqual(result('unit', { seconds: 3, reused: 't-2' }));
  });

  test('[RECALL-BUS-U05] two runs limited to the same paths recall each other; other paths, or a suite without paths, nothing', () => {
    const queue = fresh();
    const scoped = changedSuite(0, (suite) => void (suite.paths = 'pnpm vitest run $VERBO_PATHS'));
    new RememberService(queue).execute(
      photo('t-1', { paths: ['src/a', 'src/b'] }),
      scoped,
      result('unit'),
    );
    new RememberService(queue).execute(
      photo('t-1', { paths: ['src/a', 'src/b'] }),
      scoped,
      result('e2e'),
    );
    expect(
      new RecallService(queue).execute(photo('t-2', { paths: ['src/a', 'src/b'] }), scoped, 'unit'),
    ).toStrictEqual(result('unit', { reused: 't-1' }));
    expect(
      new RecallService(queue).execute(photo('t-2', { paths: ['src/a'] }), scoped, 'unit'),
    ).toBeUndefined();
    expect(
      new RecallService(queue).execute(
        photo('t-2', { paths: ['src/a', 'src/b', 'src/c'] }),
        scoped,
        'unit',
      ),
    ).toBeUndefined();
    expect(
      new RecallService(queue).execute(photo('t-2', { paths: ['src/a', 'src/b'] }), scoped, 'e2e'),
    ).toBeUndefined();
  });

  test('[RECALL-BUS-U06] changing the paths command of a suite keeps the key of the full run, and changes the one of the limited run', () => {
    const queue = fresh();
    const scoped = changedSuite(0, (suite) => void (suite.paths = 'pnpm vitest run $VERBO_PATHS'));
    const other = changedSuite(0, (suite) => void (suite.paths = 'pnpm vitest $VERBO_PATHS'));
    new RememberService(queue).execute(photo('t-1'), RECIPE, result('unit'));
    new RememberService(queue).execute(
      photo('t-2', { paths: ['src/a'] }),
      scoped,
      result('unit', { seconds: 3 }),
    );
    expect(new RecallService(queue).execute(photo('t-3'), scoped, 'unit')).toStrictEqual(
      result('unit', { reused: 't-1' }),
    );
    expect(new RecallService(queue).execute(photo('t-3'), other, 'unit')).toStrictEqual(
      result('unit', { reused: 't-1' }),
    );
    expect(
      new RecallService(queue).execute(photo('t-3', { paths: ['src/a'] }), other, 'unit'),
    ).toBeUndefined();
  });
});
