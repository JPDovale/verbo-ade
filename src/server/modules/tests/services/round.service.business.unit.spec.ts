import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import type { TestRun } from '../../../../shared/schemas/sandbox.schema';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as FixedGit } from '../../../shared/providers/git/mocks/fixed.mock';
import { QueueRepository } from '../repositories/queue.repository';
import { RoundService, type Scripted } from './round.service';

const AT = '2026-12-09T12:00:00.000Z';

/** O repositório que o git de mentira conhece (ele não toca no disco). */
const PROJECT = '/repos/loja';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** A fila gravando numa pasta nova, o git que conhece a loja, o relógio parado e o serviço. */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-round-'));
  roots.push(dir);
  const queue = new QueueRepository(new FsAdapter(dir));
  const git = new FixedGit([PROJECT]);
  return { queue, git, round: new RoundService(queue, git, new FixedClock(AT)) };
}

/** O lint, que passou e escreveu uma linha. */
const LINT: Scripted = {
  name: 'Lint',
  command: 'evals/lint.sh',
  passed: true,
  code: 0,
  expired: false,
  output: 'tudo certo\n',
};

/** Os tipos, que falharam com uma saída sem quebra de linha no fim. */
const TIPOS: Scripted = {
  name: 'Tipos',
  command: 'evals/tipos.sh',
  passed: false,
  code: 2,
  expired: false,
  output: 'a.ts(3): erro',
};

/** O e2e, que passou do tempo sem escrever nada. */
const E2E: Scripted = {
  name: 'E2E',
  command: 'evals/e2e.sh',
  passed: false,
  code: null,
  expired: true,
  output: '',
};

/** A execução das baterias de uma rodada, já terminada, com a bateria `unit`. */
const BATTERIES: TestRun = {
  id: 't-baterias',
  project: PROJECT,
  source: PROJECT,
  branch: 'main',
  commit: 'foto-9',
  base: 'develop',
  suites: ['unit'],
  requester: 'c1',
  agent: 'dev',
  status: 'passed',
  slot: 1,
  ahead: 0,
  created: AT,
  started: AT,
  finished: AT,
  results: [{ suite: 'unit', status: 'passed', code: 0, seconds: 4, tail: 'ok\n' }],
  error: null,
};

/**
 * A execução nova de uma rodada sem baterias, como o serviço a grava: a primeira foto da pasta, já
 * terminada na hora do relógio, sem vaga e sem agente (os casos dão o resto).
 */
const RECORDED: TestRun = {
  id: 't-t1',
  project: PROJECT,
  source: PROJECT,
  branch: 'main',
  commit: 'foto-1',
  tree: 'arvore-1',
  base: null,
  suites: [],
  requester: 'c1',
  status: 'passed',
  slot: null,
  ahead: 0,
  created: AT,
  started: AT,
  finished: AT,
  results: [],
  error: null,
};

describe('RoundService', () => {
  test('[ROUND-BUS-U01] a round of scripts only becomes a new finished run of the project, from a snapshot of the folder, with each script as a suite and its output in the log', async () => {
    const w = world();
    const run = await w.round.execute({
      source: PROJECT,
      requester: 'c1',
      agent: 'dev',
      base: 'develop',
      scripts: [LINT, TIPOS],
    });
    const expected: TestRun = {
      ...RECORDED,
      base: 'develop',
      suites: ['Lint', 'Tipos'],
      agent: 'dev',
      status: 'failed',
      results: [
        { suite: 'Lint', status: 'passed', code: 0, seconds: 0, tail: 'tudo certo\n' },
        { suite: 'Tipos', status: 'failed', code: 2, seconds: 0, tail: 'a.ts(3): erro' },
      ],
    };
    expect(run).toStrictEqual(ok(expected));
    expect(w.queue.get('t-t1')).toStrictEqual(expected);
    expect(w.git.refs).toStrictEqual(['tests/t-t1']);
    expect(w.queue.log('t-t1')).toBe(
      '▸ Lint: evals/lint.sh\ntudo certo\n▸ Lint: código 0\n▸ Tipos: evals/tipos.sh\na.ts(3): erro\n▸ Tipos: código 2\n',
    );
  });

  test('[ROUND-BUS-U02] a round where every script passed is a passed run, and without an agent the run has none', async () => {
    const w = world();
    const run = await w.round.execute({
      source: PROJECT,
      requester: 'c1',
      base: null,
      scripts: [LINT],
    });
    expect(run).toStrictEqual(
      ok({
        ...RECORDED,
        suites: ['Lint'],
        results: [{ suite: 'Lint', status: 'passed', code: 0, seconds: 0, tail: 'tudo certo\n' }],
      }),
    );
  });

  test('[ROUND-BUS-U03] a script that ran out of time is a timeout suite, and the log says it passed the limit', async () => {
    const w = world();
    const run = await w.round.execute({
      source: PROJECT,
      requester: 'c1',
      base: null,
      scripts: [E2E],
    });
    expect(run).toStrictEqual(
      ok({
        ...RECORDED,
        suites: ['E2E'],
        status: 'failed',
        results: [{ suite: 'E2E', status: 'timeout', code: null, seconds: 0, tail: '' }],
      }),
    );
    expect(w.queue.log('t-t1')).toBe('▸ E2E: evals/e2e.sh\n▸ E2E: passou do limite\n');
  });

  test('[ROUND-BUS-U04] with the run of the batteries, the scripts enter it before them, in the suites, the results and both logs, without a new run or snapshot', async () => {
    const w = world();
    w.queue.add(BATTERIES);
    w.queue.keep(
      't-baterias',
      '▸ unit: pnpm test\nok\n',
      '▸ unit: pnpm test\n\u001B[32mok\u001B[0m\n',
    );
    const run = await w.round.execute({
      source: PROJECT,
      requester: 'c1',
      agent: 'dev',
      base: 'develop',
      scripts: [LINT],
      into: 't-baterias',
    });
    const joined: TestRun = {
      ...BATTERIES,
      suites: ['Lint', 'unit'],
      results: [
        { suite: 'Lint', status: 'passed', code: 0, seconds: 0, tail: 'tudo certo\n' },
        { suite: 'unit', status: 'passed', code: 0, seconds: 4, tail: 'ok\n' },
      ],
    };
    expect(run).toStrictEqual(ok(joined));
    expect(w.queue.all()).toStrictEqual([joined]);
    expect(w.git.refs).toStrictEqual([]);
    expect(w.queue.log('t-baterias')).toBe(
      '▸ Lint: evals/lint.sh\ntudo certo\n▸ Lint: código 0\n▸ unit: pnpm test\nok\n',
    );
    expect(w.queue.log('t-baterias', true)).toBe(
      '▸ Lint: evals/lint.sh\ntudo certo\n▸ Lint: código 0\n▸ unit: pnpm test\n\u001B[32mok\u001B[0m\n',
    );
  });

  test('[ROUND-BUS-U05] a run of the batteries that is not in the queue is refused', async () => {
    const w = world();
    const run = await w.round.execute({
      source: PROJECT,
      requester: 'c1',
      base: null,
      scripts: [LINT],
      into: 't-sumiu',
    });
    expect(run).toStrictEqual(
      fail({ code: 'not-found', message: 'A execução t-sumiu não está na fila.' }),
    );
    expect(w.queue.all()).toStrictEqual([]);
  });

  test('[ROUND-BUS-U06] a folder outside any repository records nothing', async () => {
    const w = world();
    const run = await w.round.execute({
      source: '/fora',
      requester: 'c1',
      base: null,
      scripts: [LINT],
    });
    expect(run).toStrictEqual(
      fail({ code: 'not-a-repository', message: '/fora não está num repositório git.' }),
    );
    expect(w.queue.all()).toStrictEqual([]);
    expect(w.git.refs).toStrictEqual([]);
  });
});
