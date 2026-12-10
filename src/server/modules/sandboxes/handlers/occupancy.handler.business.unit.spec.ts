import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { ListService } from '../services/list.service';
import { OccupancyService } from '../services/occupancy.service';
import { ViewService } from '../services/view.service';
import { OccupancyHandler } from './occupancy.handler';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-occupancy-handler-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function sandbox(id: string, project: string): SandboxRecord {
  return {
    id,
    project,
    kind: 'sandbox',
    name: id,
    path: `/sandboxes/${id}`,
    from: 'main',
    branch: null,
    ports: { PORT: 20000 },
    open: 'PORT',
    prepared: true,
    created: '2026-12-01T10:00:00.000Z',
  };
}

/** Na loja, `a` rodando e `b` na fila; no blog, `c` rodando. */
function handler(): OccupancyHandler {
  const records = new RecordsRepository(new FsAdapter(folder()));
  const runs = new RunsRepository();
  records.put(sandbox('a', '/repos/loja'));
  records.put(sandbox('b', '/repos/loja'));
  records.put(sandbox('c', '/repos/blog'));
  runs.set('a', 'running');
  runs.set('b', 'queued');
  runs.set('c', 'running');
  return new OccupancyHandler(
    new OccupancyService(new ListService(records, new ViewService(runs))),
  );
}

describe('OccupancyHandler', () => {
  test('[OCCU1-BUS-U01] gives what the service counts, summing every project', async () => {
    expect(await dispatch(handler(), {})).toStrictEqual({
      ok: true,
      value: { running: 2, queued: 1 },
    });
  });

  test('[OCCU1-BUS-U02] a listing that fails gives the error back', async () => {
    const error = { code: 'io-failed', message: 'sandboxes.yaml: sem permissão' };
    const records = new RecordsRepository(
      new FaultyMock(new FsAdapter(folder()), { 'sandboxes.yaml': error }),
    );
    const list = new ListService(records, new ViewService(new RunsRepository()));
    expect(await dispatch(new OccupancyHandler(new OccupancyService(list)), {})).toStrictEqual({
      ok: false,
      error,
    });
  });
});
