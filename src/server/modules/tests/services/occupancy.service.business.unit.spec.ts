import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { TestRun } from '../../../../shared/schemas/sandbox.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { QueueRepository } from '../repositories/queue.repository';
import { OccupancyService } from './occupancy.service';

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
    suites: ['unit'],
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

function queueWith(runs: readonly TestRun[]): QueueRepository {
  const root = mkdtempSync(join(tmpdir(), 'verbo-tests-occupancy-'));
  roots.push(root);
  const queue = new QueueRepository(new FsAdapter(root));
  runs.forEach((one) => queue.add(one));
  return queue;
}

describe('OccupancyService', () => {
  test('[OCCU4-BUS-U01] counts the running in a slot and the queued of every project', () => {
    const queue = queueWith([
      run('loja-1', { status: 'running', slot: 1 }),
      run('loja-2', {}),
      run('blog-1', { project: '/blog', source: '/blog', status: 'running', slot: 1 }),
      run('blog-2', { project: '/blog', source: '/blog', status: 'running', slot: 2 }),
      run('blog-3', { project: '/blog', source: '/blog' }),
      run('blog-4', { project: '/blog', source: '/blog' }),
      run('done', { status: 'passed', slot: 2 }),
    ]);
    expect(new OccupancyService(queue).execute()).toStrictEqual({ running: 3, queued: 3 });
  });

  test('[OCCU4-BUS-U02] a run answered by the cache holds no slot and is not counted as running', () => {
    const queue = queueWith([
      run('cached', { status: 'running', slot: null }),
      run('slotted', { status: 'running', slot: 1 }),
    ]);
    expect(new OccupancyService(queue).execute()).toStrictEqual({ running: 1, queued: 0 });
  });

  test('[OCCU4-BUS-U03] no run at all is nothing running and nothing queued', () => {
    expect(new OccupancyService(queueWith([])).execute()).toStrictEqual({
      running: 0,
      queued: 0,
    });
  });
});
