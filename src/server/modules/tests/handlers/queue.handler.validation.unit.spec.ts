import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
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
  test('[QUEU1-VAL-U01] the IPC rejects a relative project and an extra field', async () => {
    const answers = await Promise.all([
      dispatch(handler(), { project: 'relative/project' }),
      dispatch(handler(), { project: '/loja', limit: 10 }),
    ]);
    expect(answers.map((answer) => !answer.ok && answer.error.code)).toStrictEqual([
      'invalid-input',
      'invalid-input',
    ]);
  });
});
