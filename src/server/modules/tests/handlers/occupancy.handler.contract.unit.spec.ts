import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { testsContract } from '../../../../shared/contracts/tests.contract';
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

describe('OccupancyHandler (contract)', () => {
  test('[OCCU3-CTR-U01] serves the occupancy operation of the tests contract', () => {
    expect(handler().contract).toBe(testsContract.occupancy);
  });

  test('[OCCU3-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const answer = await dispatch(handler(), {});
    expect(answer.ok && testsContract.occupancy.output.safeParse(answer.value).success).toBe(true);
  });
});
