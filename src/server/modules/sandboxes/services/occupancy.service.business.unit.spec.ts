import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { ListService } from './list.service';
import { OccupancyService } from './occupancy.service';
import { ViewService } from './view.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-occupancy-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function sandbox(
  id: string,
  project: string,
  kind: SandboxRecord['kind'],
  ports: Record<string, number> = { PORT: 20000 },
): SandboxRecord {
  return {
    id,
    project,
    kind,
    name: id,
    path: `/sandboxes/${id}`,
    from: 'main',
    branch: null,
    ports,
    open: null,
    prepared: true,
    created: '2026-12-01T10:00:00.000Z',
  };
}

/** Os registros e os estados dados, e a listagem de todos os projetos sobre eles. */
function world() {
  const records = new RecordsRepository(new FsAdapter(folder()));
  const runs = new RunsRepository();
  return { records, runs, list: new ListService(records, new ViewService(runs)) };
}

describe('OccupancyService', () => {
  test('[OCCU2-BUS-U01] preparing, starting and running hold a place of the limit, whatever the project', () => {
    const { records, runs, list } = world();
    records.put(sandbox('a', '/repos/loja', 'sandbox'));
    records.put(sandbox('b', '/repos/loja', 'task'));
    records.put(sandbox('c', '/repos/blog', 'sandbox'));
    runs.set('a', 'preparing');
    runs.set('b', 'starting');
    runs.set('c', 'running');
    expect(new OccupancyService(list).execute()).toStrictEqual({
      ok: true,
      value: { running: 3, queued: 0 },
    });
  });

  test('[OCCU2-BUS-U02] the worktree and the sandboxes stopped, failed or stopping hold no place', () => {
    const { records, runs, list } = world();
    records.put(sandbox('w', '/repos/loja', 'task', {}));
    records.put(sandbox('s', '/repos/loja', 'sandbox'));
    records.put(sandbox('f', '/repos/loja', 'sandbox'));
    records.put(sandbox('g', '/repos/blog', 'sandbox'));
    records.put(sandbox('u', '/repos/blog', 'sandbox'));
    runs.set('f', 'failed');
    runs.set('g', 'stopping');
    runs.set('u', 'running');
    expect(new OccupancyService(list).execute()).toStrictEqual({
      ok: true,
      value: { running: 1, queued: 0 },
    });
  });

  test('[OCCU2-BUS-U03] the queued of two projects are summed', () => {
    const { records, runs, list } = world();
    records.put(sandbox('a', '/repos/loja', 'sandbox'));
    records.put(sandbox('b', '/repos/loja', 'task'));
    records.put(sandbox('c', '/repos/blog', 'sandbox'));
    runs.set('a', 'queued');
    runs.set('b', 'queued');
    runs.set('c', 'queued');
    expect(new OccupancyService(list).execute()).toStrictEqual({
      ok: true,
      value: { running: 0, queued: 3 },
    });
  });

  test('[OCCU2-BUS-U04] a listing that fails passes the same error on', () => {
    const error = { code: 'io-failed', message: 'sandboxes.yaml: sem permissão' };
    const records = new RecordsRepository(
      new FaultyMock(new FsAdapter(folder()), { 'sandboxes.yaml': error }),
    );
    const list = new ListService(records, new ViewService(new RunsRepository()));
    expect(new OccupancyService(list).execute()).toStrictEqual({ ok: false, error });
  });
});
