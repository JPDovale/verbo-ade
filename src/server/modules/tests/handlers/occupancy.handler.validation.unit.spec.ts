import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { QueueRepository } from '../repositories/queue.repository';
import { OccupancyService } from '../services/occupancy.service';
import { OccupancyHandler } from './occupancy.handler';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function handler(): OccupancyHandler {
  const root = mkdtempSync(join(tmpdir(), 'verbo-tests-occupancy-handler-'));
  roots.push(root);
  return new OccupancyHandler(new OccupancyService(new QueueRepository(new FsAdapter(root))));
}

describe('OccupancyHandler (validation)', () => {
  test('[OCCU3-VAL-U01] refuses an input with a field the contract does not know', async () => {
    expect(await dispatch(handler(), { project: '/loja' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "project"' },
    });
  });
});
