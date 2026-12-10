import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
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

describe('OccupancyHandler (validation)', () => {
  test('[OCCU1-VAL-U01] refuses an input with a field the contract does not know', async () => {
    expect(await dispatch(handler(), { project: '/repos/loja' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "project"' },
    });
  });
});
