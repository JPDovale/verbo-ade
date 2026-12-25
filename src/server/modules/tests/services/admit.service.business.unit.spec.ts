import { mkdtempSync, rmSync } from 'node:fs';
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
import { FixedMock as FixedGit } from '../../../shared/providers/git/mocks/fixed.mock';
import { AdmitService } from './admit.service';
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

/** Uma execução da foto com a árvore `arvore-a`, na base `main`. */
function photo(id: string, fields: Partial<TestRun> = {}): TestRun {
  return queued(id, { tree: 'arvore-a', base: 'main', suites: ['unit', 'e2e'], ...fields });
}

/** O resultado de uma bateria que rodou. */
function result(suite: string, fields: Partial<SuiteResult> = {}): SuiteResult {
  return { suite, status: 'passed', code: 0, seconds: 42, tail: 'tudo certo', ...fields };
}

describe('AdmitService', () => {
  test('[ADMIT-BUS-U01] a run whose suites all passed on this code enters finished, with the results of the cache', async () => {
    const queue = fresh();
    const remember = new RememberService(queue);
    remember.execute(photo('t-1'), RECIPE, result('unit'));
    remember.execute(photo('t-1'), RECIPE, result('e2e'));
    const admit = new AdmitService(new FixedGit(['/loja']), queue, new RecallService(queue));
    expect(await admit.execute(photo('t-2'), RECIPE)).toStrictEqual({
      ok: true,
      value: photo('t-2', {
        status: 'passed',
        results: [result('unit', { reused: 't-1' }), result('e2e', { reused: 't-1' })],
        finished: AT,
      }),
    });
  });

  test('[ADMIT-BUS-U02] with a suite missing from the cache, or without a recipe, the run waits its turn', async () => {
    const queue = fresh();
    new RememberService(queue).execute(photo('t-1'), RECIPE, result('unit'));
    const admit = new AdmitService(new FixedGit(['/loja']), queue, new RecallService(queue));
    expect(await admit.execute(photo('t-2'), RECIPE)).toStrictEqual({
      ok: true,
      value: photo('t-2'),
    });
    expect(await admit.execute(photo('t-3'), null)).toStrictEqual({
      ok: true,
      value: photo('t-3', { ahead: 1 }),
    });
  });

  test('[ADMIT-BUS-U03] a run limited to paths does not enter finished with the cache of a full run, only with the one of the same paths', async () => {
    const queue = fresh();
    const scoped = recipeStored.schema.parse({
      version: 1,
      setup: ['pnpm install'],
      run: 'pnpm dev',
      ports: [{ env: 'PORT' }],
      tests: { suites: [{ id: 'unit', run: 'pnpm test', paths: 'pnpm vitest run $VERBO_PATHS' }] },
    });
    const remember = new RememberService(queue);
    remember.execute(photo('t-1', { suites: ['unit'] }), scoped, result('unit'));
    const admit = new AdmitService(new FixedGit(['/loja']), queue, new RecallService(queue));
    const limited = photo('t-2', { suites: ['unit'], paths: ['src/a'] });
    expect(await admit.execute(limited, scoped)).toStrictEqual({ ok: true, value: limited });
    remember.execute(limited, scoped, result('unit', { seconds: 3 }));
    expect(
      await admit.execute(photo('t-3', { suites: ['unit'], paths: ['src/a'] }), scoped),
    ).toStrictEqual({
      ok: true,
      value: photo('t-3', {
        suites: ['unit'],
        paths: ['src/a'],
        status: 'passed',
        results: [result('unit', { seconds: 3, reused: 't-2' })],
        finished: AT,
      }),
    });
  });
});
