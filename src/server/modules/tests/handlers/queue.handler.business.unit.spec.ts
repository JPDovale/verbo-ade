import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { QueueRepository } from '../repositories/queue.repository';
import { QueueService } from '../services/queue.service';
import { QueueHandler } from './queue.handler';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function handler(): QueueHandler {
  const root = mkdtempSync(join(tmpdir(), 'verbo-tests-queue-'));
  roots.push(root);
  return new QueueHandler(new QueueService(new QueueRepository(new FsAdapter(root))));
}

describe('QueueHandler', () => {
  test('[QUEU1-BUS-U01] answers the queue of the project', async () => {
    expect(await handler().handle({ project: '/loja' })).toStrictEqual({
      ok: true,
      value: { running: [], queued: [], suites: { passed: 0, failed: 0, pending: 0 } },
    });
  });
});
