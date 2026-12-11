import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { sandboxesContract } from '../../../../shared/contracts/sandboxes.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { ListService } from '../services/list.service';
import { OccupancyService } from '../services/occupancy.service';
import { ViewService } from '../services/view.service';
import { OccupancyHandler } from './occupancy.handler';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function handler(): OccupancyHandler {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-occupancy-handler-'));
  roots.push(dir);
  const records = new RecordsRepository(new FsAdapter(dir));
  const list = new ListService(records, new ViewService(new RunsRepository()));
  return new OccupancyHandler(new OccupancyService(list));
}

describe('OccupancyHandler (contract)', () => {
  test('[OCCU1-CTR-U01] serves the occupancy operation of the sandboxes contract', () => {
    expect(handler().contract).toBe(sandboxesContract.occupancy);
  });

  test('[OCCU1-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const answer = await dispatch(handler(), {});
    expect(answer.ok && sandboxesContract.occupancy.output.safeParse(answer.value).success).toBe(
      true,
    );
  });
});
