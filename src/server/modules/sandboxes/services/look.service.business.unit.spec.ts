import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { LookService } from './look.service';
import { ViewService } from './view.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-look-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** A cópia de uma tarefa gravada, com uma porta, e o serviço montado como no servidor. */
function world() {
  const records = new RecordsRepository(new FsAdapter(folder()));
  const runs = new RunsRepository();
  const record: SandboxRecord = {
    id: 'busca-t1',
    project: '/projetos/loja',
    name: 'Busca',
    path: '/copias/busca',
    from: 'main',
    branch: 'verbo/busca-t1',
    ports: { PORT: 20000 },
    open: 'PORT',
    prepared: true,
    created: '2026-11-26T12:00:00.000Z',
    kind: 'task',
  };
  records.put(record);
  return { records, runs, record, look: new LookService(records, runs, new ViewService(runs)) };
}

describe('LookService', () => {
  test('[LOOK0-BUS-U01] the sandbox of the folder as it is now, with the output of the application', () => {
    const { runs, record, look } = world();
    runs.set('busca-t1', 'running');
    runs.append('busca-t1', '▸ pnpm dev\npronto\n');
    expect(look.execute('/copias/busca')).toStrictEqual({
      sandbox: {
        id: 'busca-t1',
        kind: 'task',
        project: record.project,
        name: 'Busca',
        path: '/copias/busca',
        from: 'main',
        branch: 'verbo/busca-t1',
        ports: { PORT: 20000 },
        status: 'running',
        url: 'http://localhost:20000',
        error: null,
      },
      log: '▸ pnpm dev\npronto\n',
    });
  });

  test('[LOOK0-BUS-U02] a folder that is not of any sandbox gives nothing', () => {
    const { records, look } = world();
    expect(look.execute('/copias/outra')).toBe(null);
    records.remove('busca-t1');
    expect(look.execute('/copias/busca')).toBe(null);
  });
});
