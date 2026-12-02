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
import { ViewService } from './view.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-list-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function sandbox(id: string, project: string, port: number): SandboxRecord {
  return {
    id,
    project,
    name: id,
    path: `/sandboxes/${id}`,
    from: 'main',
    branch: null,
    ports: { PORT: port },
    open: 'PORT',
    prepared: false,
    created: '2026-11-26T12:00:00.000Z',
  };
}

describe('ListService', () => {
  test('[LIST4-BUS-U01] lists the sandboxes of every project, each with its state of now, and the limits', () => {
    const records = new RecordsRepository(new FsAdapter(folder()));
    const runs = new RunsRepository();
    records.put(sandbox('a', '/repos/loja', 20000));
    records.put(sandbox('b', '/repos/site', 20001));
    runs.set('b', 'running');
    records.setLimit('/repos/site', 2);
    expect(new ListService(records, new ViewService(runs)).execute()).toStrictEqual({
      ok: true,
      value: {
        limits: { '/repos/site': 2 },
        sandboxes: [
          {
            id: 'a',
            kind: 'sandbox',
            project: '/repos/loja',
            name: 'a',
            path: '/sandboxes/a',
            from: 'main',
            branch: null,
            ports: { PORT: 20000 },
            status: 'stopped',
            url: 'http://localhost:20000',
            error: null,
          },
          {
            id: 'b',
            kind: 'sandbox',
            project: '/repos/site',
            name: 'b',
            path: '/sandboxes/b',
            from: 'main',
            branch: null,
            ports: { PORT: 20001 },
            status: 'running',
            url: 'http://localhost:20001',
            error: null,
          },
        ],
      },
    });
  });

  test('[LIST4-BUS-U02] no sandboxes yet is an empty list', () => {
    const records = new RecordsRepository(new FsAdapter(folder()));
    const list = new ListService(records, new ViewService(new RunsRepository()));
    expect(list.execute()).toStrictEqual({ ok: true, value: { sandboxes: [], limits: {} } });
  });

  test('[LIST4-BUS-U03] a sandboxes.yaml that cannot be read passes the error on', () => {
    const error = { code: 'io-failed', message: 'sandboxes.yaml: sem permissão' };
    const records = new RecordsRepository(
      new FaultyMock(new FsAdapter(folder()), { 'sandboxes.yaml': error }),
    );
    const list = new ListService(records, new ViewService(new RunsRepository()));
    expect(list.execute()).toStrictEqual({ ok: false, error });
  });
});
