import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import {
  recipeStored,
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

/** A receita em que as duas baterias aceitam caminhos (com `paths`). */
const SCOPED = recipeStored.schema.parse({
  version: 1,
  setup: ['pnpm install'],
  run: 'pnpm dev',
  ports: [{ env: 'PORT' }],
  tests: {
    suites: [
      { id: 'unit', run: 'pnpm test', paths: 'pnpm vitest run $VERBO_PATHS', timeout: 60 },
      { id: 'e2e', run: 'pnpm e2e', paths: 'pnpm playwright test $VERBO_PATHS' },
    ],
  },
});

/** Uma execução da foto com a árvore `arvore-a`, na base `main`. */
function photo(id: string, fields: Partial<TestRun> = {}): TestRun {
  return queued(id, { tree: 'arvore-a', base: 'main', suites: ['unit', 'e2e'], ...fields });
}

/** O resultado de uma bateria que rodou. */
function result(suite: string, fields: Partial<SuiteResult> = {}): SuiteResult {
  return { suite, status: 'passed', code: 0, seconds: 42, tail: 'tudo certo', ...fields };
}

describe('RememberService', () => {
  test('[REMEMB-BUS-U01] a failure or a timeout is never kept, and one with the same key takes the pass out', () => {
    const dir = root();
    const queue = fresh(dir);
    new RememberService(queue).execute(
      photo('t-1'),
      RECIPE,
      result('unit', { status: 'failed', code: 1 }),
    );
    new RememberService(queue).execute(
      photo('t-1'),
      RECIPE,
      result('e2e', { status: 'timeout', code: null }),
    );
    expect(new RecallService(queue).execute(photo('t-2'), RECIPE, 'unit')).toBeUndefined();
    expect(new RecallService(queue).execute(photo('t-2'), RECIPE, 'e2e')).toBeUndefined();
    new RememberService(queue).execute(photo('t-1'), RECIPE, result('unit'));
    new RememberService(queue).execute(
      photo('t-3'),
      RECIPE,
      result('unit', { status: 'failed', code: 1 }),
    );
    expect(new RecallService(queue).execute(photo('t-4'), RECIPE, 'unit')).toBeUndefined();
    expect(new RecallService(fresh(dir)).execute(photo('t-4'), RECIPE, 'unit')).toBeUndefined();
  });

  test('[REMEMB-BUS-U02] a fresh run recalls nothing, but what passes in it is kept for the next ones', () => {
    const queue = fresh();
    new RememberService(queue).execute(photo('t-1'), RECIPE, result('unit'));
    const again = photo('t-2', { fresh: true });
    expect(new RecallService(queue).execute(again, RECIPE, 'unit')).toBeUndefined();
    new RememberService(queue).execute(again, RECIPE, result('unit', { seconds: 7 }));
    expect(new RecallService(queue).execute(photo('t-3'), RECIPE, 'unit')).toStrictEqual(
      result('unit', { seconds: 7, reused: 't-2' }),
    );
  });

  test('[REMEMB-BUS-U03] skipped and reused results are not kept again', () => {
    const queue = fresh();
    new RememberService(queue).execute(
      photo('t-1'),
      RECIPE,
      result('unit', { status: 'skipped', code: null }),
    );
    new RememberService(queue).execute(photo('t-1'), RECIPE, result('e2e', { reused: 't-0' }));
    expect(new RecallService(queue).execute(photo('t-2'), RECIPE, 'unit')).toBeUndefined();
    expect(new RecallService(queue).execute(photo('t-2'), RECIPE, 'e2e')).toBeUndefined();
  });

  test('[REMEMB-BUS-U04] the cache keeps the last 500 suites, and only the end of a long output', () => {
    const dir = root();
    mkdirSync(join(dir, 'tests'), { recursive: true });
    const entries = Array.from({ length: 500 }, (_, at) => ({
      key: `k${String(at)}`,
      run: 't-0',
      suite: 'unit',
      code: 0,
      seconds: 1,
      tail: '',
    }));
    // Um JSON também é YAML: o cache cheio, como o disco o guarda.
    writeFileSync(join(dir, 'tests', 'cache.yaml'), JSON.stringify({ version: 1, entries }));
    const queue = fresh(dir);
    new RememberService(queue).execute(photo('t-1'), RECIPE, result('unit'));
    new RememberService(queue).execute(
      photo('t-2', { tree: 'longa' }),
      RECIPE,
      result('e2e', { tail: `${'x'.repeat(5000)}fim` }),
    );
    const keys = readFileSync(join(dir, 'tests', 'cache.yaml'), 'utf8')
      .split('\n')
      .filter((line) => line.startsWith('  - key: '));
    expect(keys).toHaveLength(500);
    expect(keys.slice(0, 1)).toStrictEqual(['  - key: k2']);
    const again = fresh(dir);
    expect(new RecallService(again).execute(photo('t-3'), RECIPE, 'unit')?.reused).toBe('t-1');
    const tail =
      new RecallService(again).execute(photo('t-3', { tree: 'longa' }), RECIPE, 'e2e')?.tail ?? '';
    expect(tail).toHaveLength(1000);
    expect(tail.endsWith('fim')).toBe(true);
  });

  test('[REMEMB-BUS-U05] a frozen queue keeps using the cache but writes nothing more', () => {
    const dir = root();
    const queue = fresh(dir);
    queue.freeze();
    new RememberService(queue).execute(photo('t-1'), RECIPE, result('unit'));
    expect(new RecallService(queue).execute(photo('t-2'), RECIPE, 'unit')?.reused).toBe('t-1');
    expect(new RecallService(fresh(dir)).execute(photo('t-2'), RECIPE, 'unit')).toBeUndefined();
  });

  test('[REMEMB-BUS-U06] the pass of a run limited to paths is kept apart from the full one, with the same fields as today', () => {
    const dir = root();
    new RememberService(fresh(dir)).execute(photo('t-1'), SCOPED, result('unit'));
    new RememberService(fresh(dir)).execute(
      photo('t-2', { paths: ['src/a'] }),
      SCOPED,
      result('unit', { seconds: 3 }),
    );
    const fields = ['key', 'run', 'suite', 'code', 'seconds', 'tail'];
    expect(
      fresh(dir)
        .cache()
        .map((entry) => Object.keys(entry)),
    ).toStrictEqual([fields, fields]);
    // O resumo dos caminhos vai só dentro da chave: uma parte a mais.
    expect(
      fresh(dir)
        .cache()
        .map((entry) => entry.key.split(' ').length),
    ).toStrictEqual([4, 5]);
    expect(
      new RecallService(fresh(dir)).execute(photo('t-3', { paths: ['src/a'] }), SCOPED, 'unit'),
    ).toStrictEqual(result('unit', { seconds: 3, reused: 't-2' }));
    expect(new RecallService(fresh(dir)).execute(photo('t-3'), SCOPED, 'unit')).toStrictEqual(
      result('unit', { reused: 't-1' }),
    );
  });

  test('[REMEMB-BUS-U07] a failure of a run limited to paths takes out only the pass with the same paths', () => {
    const queue = fresh();
    new RememberService(queue).execute(photo('t-1'), SCOPED, result('unit'));
    new RememberService(queue).execute(photo('t-2', { paths: ['src/a'] }), SCOPED, result('unit'));
    new RememberService(queue).execute(photo('t-2', { paths: ['src/b'] }), SCOPED, result('unit'));
    new RememberService(queue).execute(
      photo('t-3', { paths: ['src/a'] }),
      SCOPED,
      result('unit', { status: 'failed', code: 1 }),
    );
    expect(
      new RecallService(queue).execute(photo('t-4', { paths: ['src/a'] }), SCOPED, 'unit'),
    ).toBeUndefined();
    expect(
      new RecallService(queue).execute(photo('t-4', { paths: ['src/b'] }), SCOPED, 'unit')?.reused,
    ).toBe('t-2');
    expect(new RecallService(queue).execute(photo('t-4'), SCOPED, 'unit')?.reused).toBe('t-1');
  });
});
