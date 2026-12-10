import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { TestRun } from '../../../../shared/schemas/sandbox.schema';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { QueueRepository } from '../repositories/queue.repository';
import { OccupancyService } from '../services/occupancy.service';
import { OccupancyHandler } from './occupancy.handler';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function run(id: string, project: string, change: Partial<TestRun>): TestRun {
  return {
    id,
    project,
    source: project,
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

/** Na loja, uma rodando e uma na fila; no blog, uma na fila. */
function handler(): OccupancyHandler {
  const root = mkdtempSync(join(tmpdir(), 'verbo-tests-occupancy-handler-'));
  roots.push(root);
  const queue = new QueueRepository(new FsAdapter(root));
  queue.add(run('loja-1', '/loja', { status: 'running', slot: 1 }));
  queue.add(run('loja-2', '/loja', {}));
  queue.add(run('blog-1', '/blog', {}));
  return new OccupancyHandler(new OccupancyService(queue));
}

describe('OccupancyHandler', () => {
  test('[OCCU3-BUS-U01] gives what the service counts, summing every project', async () => {
    expect(await dispatch(handler(), {})).toStrictEqual({
      ok: true,
      value: { running: 1, queued: 2 },
    });
  });
});
