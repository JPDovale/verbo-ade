import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { TestRun } from '../../../../shared/schemas/sandbox.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { QueueRepository } from '../repositories/queue.repository';
import { QueueService } from './queue.service';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function run(id: string, change: Partial<TestRun>): TestRun {
  return {
    id,
    project: '/loja',
    source: '/loja',
    branch: 'main',
    commit: 'abc',
    base: null,
    suites: ['unit', 'e2e'],
    requester: null,
    status: 'queued',
    slot: null,
    ahead: 0,
    created: '2026-11-26T12:00:00.000Z',
    started: null,
    finished: null,
    results: [],
    error: null,
    ...change,
  };
}

function result(suite: string, status: TestRun['results'][number]['status']) {
  return { suite, status, code: 0, seconds: 1, tail: '' };
}

function queueWith(runs: readonly TestRun[]): QueueRepository {
  const root = mkdtempSync(join(tmpdir(), 'verbo-tests-queue-'));
  roots.push(root);
  const queue = new QueueRepository(new FsAdapter(root));
  runs.forEach((one) => queue.add(one));
  return queue;
}

describe('QueueService', () => {
  test('[QUEU2-BUS-U01] the running come by slot, the queued in queue order, and their suites are counted', () => {
    const queue = queueWith([
      run('done', { status: 'passed', results: [result('unit', 'passed')] }),
      run('second', { status: 'running', slot: 2, results: [result('unit', 'failed')] }),
      run('first', { status: 'running', slot: 1, results: [result('unit', 'passed')] }),
      run('waits', {}),
      run('waits-more', { suites: ['unit'], results: [result('e2e', 'timeout')] }),
    ]);
    const answer = new QueueService(queue).execute('/loja');
    expect(answer.ok && answer.value.running.map((one) => [one.id, one.failed])).toStrictEqual([
      ['first', 0],
      ['second', 1],
    ]);
    expect(
      answer.ok && answer.value.queued.map((one) => [one.id, one.ahead, one.failed]),
    ).toStrictEqual([
      ['waits', 0, 0],
      ['waits-more', 1, 1],
    ]);
    expect(answer.ok && answer.value.suites).toStrictEqual({ passed: 1, failed: 2, pending: 4 });
  });

  test('[QUEU2-BUS-U02] a project with nothing to test has an empty queue', () => {
    const answer = new QueueService(queueWith([])).execute('/loja');
    expect(answer).toStrictEqual({
      ok: true,
      value: { running: [], queued: [], suites: { passed: 0, failed: 0, pending: 0 } },
    });
  });
});
