import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import {
  recipeStored,
  type Recipe,
  type SuiteResult,
  type TestRun,
} from '../../../../shared/schemas/sandbox.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { QueueRepository } from '../repositories/queue.repository';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { ScriptedMock as Supervisor } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { RunsRepository } from '../../sandboxes/repositories/runs.repository';
import { RecallService } from './recall.service';
import { RememberService } from './remember.service';
import { StepService } from './step.service';
import { SuiteService } from './suite.service';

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

/** A vaga pronta da foto, com as baterias da receita. */
function ready(recipe: Recipe = RECIPE) {
  return {
    slot: {
      id: 'tests-loja-1',
      project: '/loja',
      name: 'tests-1',
      path: '/vagas/loja-1',
      from: 'main',
      branch: null,
      ports: {},
      open: null,
      prepared: true,
      created: AT,
      kind: 'slot' as const,
    },
    env: {},
    suites: recipe.tests?.suites ?? [],
    recipe,
  };
}

/** O passo sobre a fila dada, com uma bateria que nunca é chamada (os casos não rodam nenhuma). */
function stepOf(queue: QueueRepository): StepService {
  const suite = new SuiteService(new RunsRepository(), new Supervisor({}), new FixedClock(AT));
  return new StepService(suite, queue, new RecallService(queue), new RememberService(queue));
}

describe('StepService', () => {
  test('[STEP-BUS-U01] a suite of a cancelled run, or one the recipe no longer has, is skipped and recorded', async () => {
    const queue = fresh();
    queue.add(photo('t-1'));
    const skipped = { status: 'skipped', code: null, seconds: 0, tail: '' } as const;
    expect(await stepOf(queue).execute(photo('t-1'), ready(), 'lint', {})).toStrictEqual({
      ok: true,
      value: { suite: 'lint', ...skipped },
    });
    queue.cancel('t-1');
    expect(await stepOf(queue).execute(photo('t-1'), ready(), 'unit', {})).toStrictEqual({
      ok: true,
      value: { suite: 'unit', ...skipped },
    });
    expect(queue.all()[0]?.results).toStrictEqual([
      { suite: 'lint', ...skipped },
      { suite: 'unit', ...skipped },
    ]);
  });

  test('[STEP-BUS-U02] a suite that already passed with the same key comes from the cache, without running', async () => {
    const queue = fresh();
    new RememberService(queue).execute(photo('t-1'), RECIPE, result('unit'));
    queue.add(photo('t-2'));
    expect(await stepOf(queue).execute(photo('t-2'), ready(), 'unit', {})).toStrictEqual({
      ok: true,
      value: result('unit', { reused: 't-1' }),
    });
    expect(queue.all()[0]?.results).toStrictEqual([result('unit', { reused: 't-1' })]);
  });

  test('[STEP-BUS-U03] a run limited to paths runs the paths command of the suite, not the full one', async () => {
    const queue = fresh();
    const supervisor = new Supervisor();
    const suite = new SuiteService(new RunsRepository(), supervisor, new FixedClock(AT));
    const step = new StepService(
      suite,
      queue,
      new RecallService(queue),
      new RememberService(queue),
    );
    const scoped = recipeStored.schema.parse({
      version: 1,
      setup: ['pnpm install'],
      run: 'pnpm dev',
      ports: [{ env: 'PORT' }],
      tests: { suites: [{ id: 'unit', run: 'pnpm test', paths: 'pnpm vitest run $VERBO_PATHS' }] },
    });
    const run = photo('t-1', { suites: ['unit'], paths: ['src/a'] });
    queue.add(run);
    const running = step.execute(run, ready(scoped), 'unit', { VERBO_PATHS: 'src/a' });
    supervisor.spawned[0]?.finish(0);
    expect(await running).toStrictEqual({
      ok: true,
      value: { suite: 'unit', status: 'passed', code: 0, seconds: 0, tail: '' },
    });
    expect(supervisor.spawned.map((spawned) => [spawned.script, spawned.env])).toStrictEqual([
      ['pnpm vitest run $VERBO_PATHS', { VERBO_PATHS: 'src/a' }],
    ]);
  });

  test('[STEP-BUS-U04] a run limited to paths skips a suite without paths in the recipe, without running it', async () => {
    const queue = fresh();
    queue.add(photo('t-1', { paths: ['src/a'] }));
    expect(
      await stepOf(queue).execute(photo('t-1', { paths: ['src/a'] }), ready(), 'unit', {}),
    ).toStrictEqual({
      ok: true,
      value: { suite: 'unit', status: 'skipped', code: null, seconds: 0, tail: '' },
    });
    expect(queue.all()[0]?.results).toStrictEqual([
      { suite: 'unit', status: 'skipped', code: null, seconds: 0, tail: '' },
    ]);
  });
});
